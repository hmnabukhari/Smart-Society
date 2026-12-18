import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, GEMINI_MODEL, GEMINI_SUPPORT_MODEL } from '../config/gemini';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  detectEmergencyComplaint,
  normalizeComplaintCategory,
  normalizeComplaintPriority,
} from '../utils/validationRules';
import { Booking } from '../models/Booking';
import { Complaint } from '../models/Complaint';
import { Vendor } from '../models/Vendor';
import { ServiceCategory } from '../models/ServiceCategory';
import { Society } from '../models/Society';
import { Department } from '../models/Department';
import { Doctor } from '../models/Doctor';
import { Tutor } from '../models/Tutor';
import { GymClass } from '../models/GymClass';
import { detectHumanHandoffRequest, type ChatwootChannelType } from './chatwootHelpers';

async function withAiTimeout<T>(promise: Promise<T>, timeoutMs = 9000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const guardedPromise = promise.catch((err) => {
    // Prevent unhandledRejection if the underlying SDK call fails after timeout fires
    if (timedOut) {
      return undefined as T;
    }
    throw err;
  });

  try {
    return await Promise.race([
      guardedPromise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error('AI request timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ServiceClassificationResult {
  category: string;
  suggestedService: string;
  confidence: number;
  reason: string;
  aiSource: 'gemini' | 'fallback';
}

export interface ComplaintTriageResult {
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  department: string;
  reason: string;
  isEmergencyFlagged: boolean;
  aiSource: 'gemini' | 'fallback';
}

function heuristicClassifyService(
  description: string,
  categories: string[]
): ServiceClassificationResult {
  const lower = description.toLowerCase();
  const keywordMap: Array<{ keywords: string[]; category: string; service: string }> = [
    { keywords: ['leak', 'pipe', 'sink', 'tap', 'drain', 'toilet', 'water', 'plumb'], category: 'Plumbing', service: 'Plumber' },
    { keywords: ['wire', 'switch', 'socket', 'light', 'fan', 'breaker', 'electr', 'power', 'spark'], category: 'Electrical services', service: 'Electrician' },
    { keywords: ['ac', 'air condition', 'cooling', 'thermostat', 'compressor', 'hvac'], category: 'AC repair', service: 'AC Technician' },
    { keywords: ['clean', 'sofa', 'carpet', 'deep clean', 'sanitiz', 'dust'], category: 'Cleaning', service: 'Cleaning Specialist' },
    { keywords: ['maid', 'housekeep', 'laundry', 'dish', 'cook', 'sweep'], category: 'Maid services', service: 'Housekeeping Aide' },
    { keywords: ['door', 'wood', 'hinge', 'cabinet', 'furniture', 'carpenter', 'lock'], category: 'Carpentry', service: 'Carpenter' },
    { keywords: ['paint', 'wall', 'ceiling', 'primer', 'brush', 'damp'], category: 'Painting', service: 'Painter' },
  ];

  for (const entry of keywordMap) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      const matched = categories.find((c) => c.toLowerCase() === entry.category.toLowerCase()) || categories[0] || 'General maintenance';
      return {
        category: matched,
        suggestedService: entry.service,
        confidence: 0.86,
        reason: 'Matched problem keywords to community service category.',
        aiSource: 'fallback',
      };
    }
  }

  const defaultCat = categories.find((c) => c.toLowerCase().includes('general')) || categories[0] || 'General maintenance';
  return {
    category: defaultCat,
    suggestedService: 'General Maintenance Technician',
    confidence: 0.65,
    reason: 'General residential maintenance request.',
    aiSource: 'fallback',
  };
}

export async function classifyServiceDescription(
  description: string,
  validCategories: string[]
): Promise<ServiceClassificationResult> {
  const categories = validCategories.length > 0 ? validCategories : ['Plumbing', 'Electrical services', 'Cleaning', 'Maid services', 'AC repair', 'Carpentry', 'Painting', 'General maintenance'];
  const ai = getGeminiClient();
  if (!ai) {
    return heuristicClassifyService(description, categories);
  }

  try {
    const response = await withAiTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analyze this resident maintenance request and map it strictly to one of the valid service categories.\n\nValid Categories: ${categories.join(', ')}\n\nRequest: "${description}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You classify residential community service requests. Choose the single closest category from the provided Valid Categories list only.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, description: 'Exact category from Valid Categories' },
              suggestedService: { type: Type.STRING, description: 'Short role title e.g. Plumber, Electrician' },
              confidence: { type: Type.NUMBER, description: 'Confidence score between 0 and 1' },
              reason: { type: Type.STRING, description: 'Concise 1-sentence reason' },
            },
            required: ['category', 'suggestedService', 'confidence', 'reason'],
          },
        },
      }),
      9000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ServiceClassificationResult>;
    const matchedCategory =
      categories.find((c) => c.toLowerCase() === String(parsed.category || '').toLowerCase()) ||
      heuristicClassifyService(description, categories).category;

    const confidence = Math.max(0.1, Math.min(1, Number(parsed.confidence) || 0.85));
    return {
      category: matchedCategory,
      suggestedService: String(parsed.suggestedService || matchedCategory).slice(0, 60),
      confidence: Number(confidence.toFixed(2)),
      reason: String(parsed.reason || 'Classified via Gemini AI.').slice(0, 200),
      aiSource: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini service classification fallback:', err instanceof Error ? err.message : err);
    return heuristicClassifyService(description, categories);
  }
}

function heuristicTriageComplaint(
  title: string,
  description: string,
  departments: string[]
): ComplaintTriageResult {
  const emergency = detectEmergencyComplaint(title, description);
  const category = normalizeComplaintCategory(`${title} ${description}`);

  let priority: 'Low' | 'Medium' | 'High' | 'Critical' = 'Medium';
  if (emergency.isEmergency) {
    priority = 'Critical';
  } else if (/urgent|broken|no water|blackout|outage|blocked|overflow/i.test(`${title} ${description}`)) {
    priority = 'High';
  } else if (/minor|flicker|cosmetic|paint|suggestion/i.test(`${title} ${description}`)) {
    priority = 'Low';
  }

  const deptByCategory: Record<string, string> = {
    'Water supply': 'Water & Plumbing Department',
    Electricity: 'Electrical Department',
    Security: 'Security & Surveillance',
    'Waste management': 'Sanitation & Waste',
    'Road maintenance': 'Civil & Roads',
    Noise: 'Community Relations',
    'General maintenance': 'General Maintenance',
  };

  const targetDept = deptByCategory[category] || 'General Maintenance';
  const matchedDept =
    departments.find((d) => d.toLowerCase().includes(targetDept.split(' ')[0].toLowerCase())) ||
    departments[0] ||
    targetDept;

  return {
    category,
    priority,
    department: matchedDept,
    reason: emergency.isEmergency
      ? `Emergency safety keyword detected ("${emergency.matchedKeyword}"). Immediate inspection required.`
      : `Categorized under ${category} based on complaint details.`,
    isEmergencyFlagged: emergency.isEmergency,
    aiSource: 'fallback',
  };
}

export async function triageComplaintWithAI(
  title: string,
  description: string,
  validDepartments: string[]
): Promise<ComplaintTriageResult> {
  const emergency = detectEmergencyComplaint(title, description);
  const ai = getGeminiClient();

  if (!ai) {
    return heuristicTriageComplaint(title, description, validDepartments);
  }

  try {
    const response = await withAiTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Triage this residential society complaint.\nTitle: "${title}"\nDescription: "${description}"\n\nValid Categories: ${COMPLAINT_CATEGORIES.join(', ')}\nValid Priorities: ${COMPLAINT_PRIORITIES.join(', ')}\nValid Departments: ${validDepartments.join(', ')}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You triage residential society complaints accurately. Return only values from the provided valid lists. Prioritize life/safety hazards (sparks, fire, gas leaks, flooding) as Critical.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              priority: { type: Type.STRING },
              department: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ['category', 'priority', 'department', 'reason'],
          },
        },
      }),
      9000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ComplaintTriageResult>;
    const normalizedCategory = normalizeComplaintCategory(String(parsed.category || `${title} ${description}`));
    const normalizedPriority = normalizeComplaintPriority(
      String(parsed.priority || 'Medium'),
      emergency.isEmergency
    );

    const matchedDept =
      validDepartments.find(
        (d) =>
          d.toLowerCase() === String(parsed.department || '').toLowerCase() ||
          d.toLowerCase().includes(String(parsed.department || '').toLowerCase().split(' ')[0])
      ) ||
      heuristicTriageComplaint(title, description, validDepartments).department;

    const isEmergencyFlagged = emergency.isEmergency || normalizedPriority === 'Critical';

    return {
      category: normalizedCategory,
      priority: normalizedPriority,
      department: matchedDept,
      reason: emergency.isEmergency
        ? `Critical safety flag triggered ("${emergency.matchedKeyword}"). ${String(parsed.reason || '')}`.trim()
        : String(parsed.reason || 'Triaged by Gemini AI.').slice(0, 220),
      isEmergencyFlagged,
      aiSource: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini complaint triage fallback:', err instanceof Error ? err.message : err);
    return heuristicTriageComplaint(title, description, validDepartments);
  }
}

export interface ComplaintSummaryInput {
  totalComplaints: number;
  byCategory: Array<{ category: string; count: number }>;
  byBlock: Array<{ block: string; count: number }>;
  byPriority: Array<{ priority: string; count: number }>;
  recentTitles: string[];
}

export async function generateComplaintSummary(stats: ComplaintSummaryInput): Promise<{
  summary: string;
  hotspots: string[];
  recommendations: string[];
  aiSource: 'gemini' | 'fallback';
}> {
  if (stats.totalComplaints === 0) {
    return {
      summary: 'No complaints are currently recorded in the system.',
      hotspots: [],
      recommendations: ['Continue routine preventive inspections across all residential blocks.'],
      aiSource: 'fallback',
    };
  }

  const topCategory = stats.byCategory[0]?.category || 'General maintenance';
  const topBlock = stats.byBlock[0]?.block || 'Block A';
  const criticalCount = stats.byPriority.find((p) => p.priority === 'Critical')?.count || 0;

  const fallbackResponse = {
    summary: `Across ${stats.totalComplaints} recorded complaints, ${topCategory} accounts for the highest volume (${stats.byCategory[0]?.count || 0} cases), with ${topBlock} reporting the most incidents (${stats.byBlock[0]?.count || 0}). ${criticalCount > 0 ? `${criticalCount} critical safety issue(s) require immediate escalation.` : 'No active critical safety spikes detected.'}`,
    hotspots: [
      `${topCategory} (${stats.byCategory[0]?.count || 0} complaints)`,
      `${topBlock} (${stats.byBlock[0]?.count || 0} complaints)`,
    ],
    recommendations: [
      `Schedule preventive audit with the department handling ${topCategory}.`,
      `Conduct a targeted infrastructure walkthrough in ${topBlock}.`,
    ],
    aiSource: 'fallback' as const,
  };

  const ai = getGeminiClient();
  if (!ai) {
    return fallbackResponse;
  }

  try {
    const response = await withAiTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Summarize these residential society complaint analytics for management:\n${JSON.stringify(stats)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a residential society operations analyst. Summarize only the exact facts present in the JSON statistics. Keep summary concise (2-3 sentences).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              hotspots: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['summary', 'hotspots', 'recommendations'],
          },
        },
      }),
      9000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      hotspots?: string[];
      recommendations?: string[];
    };

    return {
      summary: String(parsed.summary || fallbackResponse.summary),
      hotspots: Array.isArray(parsed.hotspots) && parsed.hotspots.length > 0 ? parsed.hotspots.slice(0, 4) : fallbackResponse.hotspots,
      recommendations:
        Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0
          ? parsed.recommendations.slice(0, 4)
          : fallbackResponse.recommendations,
      aiSource: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini complaint summary fallback:', err instanceof Error ? err.message : err);
    return fallbackResponse;
  }
}

type ManagementQueryIntent =
  | 'TOP_COMPLAINT_CATEGORY'
  | 'PENDING_COMPLAINTS_COUNT'
  | 'TOP_PERFORMING_VENDOR'
  | 'HIGHEST_COMPLAINT_BLOCK'
  | 'MOST_REQUESTED_SERVICE'
  | 'BOOKING_STATUS_BREAKDOWN'
  | 'CRITICAL_COMPLAINTS_LIST'
  | 'MONTHLY_OVERVIEW';

const VALID_INTENTS: ManagementQueryIntent[] = [
  'TOP_COMPLAINT_CATEGORY',
  'PENDING_COMPLAINTS_COUNT',
  'TOP_PERFORMING_VENDOR',
  'HIGHEST_COMPLAINT_BLOCK',
  'MOST_REQUESTED_SERVICE',
  'BOOKING_STATUS_BREAKDOWN',
  'CRITICAL_COMPLAINTS_LIST',
  'MONTHLY_OVERVIEW',
];

function detectIntentFallback(question: string): ManagementQueryIntent {
  const q = question.toLowerCase();
  if (q.includes('pending') || q.includes('unresolved') || q.includes('open complaint')) {
    return 'PENDING_COMPLAINTS_COUNT';
  }
  if (q.includes('vendor') && (q.includes('most') || q.includes('top') || q.includes('best'))) {
    return 'TOP_PERFORMING_VENDOR';
  }
  if (q.includes('block') || q.includes('area') || q.includes('location')) {
    return 'HIGHEST_COMPLAINT_BLOCK';
  }
  if (q.includes('service') && (q.includes('request') || q.includes('book') || q.includes('popular'))) {
    return 'MOST_REQUESTED_SERVICE';
  }
  if (q.includes('critical') || q.includes('emergency') || q.includes('urgent')) {
    return 'CRITICAL_COMPLAINTS_LIST';
  }
  if (q.includes('booking')) {
    return 'BOOKING_STATUS_BREAKDOWN';
  }
  if (q.includes('category') && q.includes('complaint')) {
    return 'TOP_COMPLAINT_CATEGORY';
  }
  return 'MONTHLY_OVERVIEW';
}

export async function runSafeManagementQuery(
  question: string,
  societyId: string
): Promise<{
  intent: ManagementQueryIntent;
  answer: string;
  data: Record<string, unknown>;
  aiSource: 'gemini' | 'fallback';
}> {
  let intent: ManagementQueryIntent = detectIntentFallback(question);
  let aiSource: 'gemini' | 'fallback' = 'fallback';
  const ai = getGeminiClient();

  if (ai) {
    try {
      const intentResp = await withAiTimeout(
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Classify this admin question into exactly one intent from: ${VALID_INTENTS.join(', ')}.\nQuestion: "${question}"`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: { type: Type.STRING },
              },
              required: ['intent'],
            },
          },
        }),
        9000
      );
      const parsed = JSON.parse((intentResp.text ?? '{}').trim()) as { intent?: string };
      if (parsed.intent && VALID_INTENTS.includes(parsed.intent as ManagementQueryIntent)) {
        intent = parsed.intent as ManagementQueryIntent;
      }
      aiSource = 'gemini';
    } catch {
      // Keep heuristic intent
    }
  }

  // Execute strictly predefined, safe parameterized Mongoose queries
  let data: Record<string, unknown> = {};
  let fallbackAnswer = '';

  if (intent === 'TOP_COMPLAINT_CATEGORY') {
    const agg = await Complaint.aggregate([
      { $match: {} },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);
    data = { categories: agg };
    const top = agg[0];
    fallbackAnswer = top
      ? `The most common complaint category is ${top._id} with ${top.count} complaint(s).`
      : 'There are no complaints recorded yet.';
  } else if (intent === 'PENDING_COMPLAINTS_COUNT') {
    const pendingStatuses = ['Submitted', 'Under Review', 'Assigned', 'In Progress'];
    const count = await Complaint.countDocuments({ status: { $in: pendingStatuses } });
    const byStatus = await Complaint.aggregate([
      { $match: { status: { $in: pendingStatuses } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    data = { pendingCount: count, breakdown: byStatus };
    fallbackAnswer = `There are currently ${count} unresolved complaint(s) awaiting completion or closure.`;
  } else if (intent === 'TOP_PERFORMING_VENDOR') {
    const vendors = await Vendor.find({ societyId })
      .sort({ completedJobs: -1, averageRating: -1 })
      .limit(3)
      .select('businessName completedJobs averageRating totalReviews')
      .lean();
    data = { topVendors: vendors };
    const top = vendors[0];
    fallbackAnswer = top
      ? `${top.businessName} leads with ${top.completedJobs} completed jobs and a ${top.averageRating.toFixed(1)}★ average rating.`
      : 'No vendor performance records found.';
  } else if (intent === 'HIGHEST_COMPLAINT_BLOCK') {
    const agg = await Complaint.aggregate([
      { $group: { _id: '$locationBlock', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    data = { blocks: agg };
    const top = agg[0];
    fallbackAnswer = top
      ? `${top._id} has the highest complaint volume with ${top.count} reported issue(s).`
      : 'No block-level complaints recorded yet.';
  } else if (intent === 'MOST_REQUESTED_SERVICE') {
    const agg = await Booking.aggregate([
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);
    const categories = await ServiceCategory.find({ societyId }).lean();
    const catMap = new Map(categories.map((c) => [String(c._id), c.name]));
    const enriched = agg.map((item) => ({
      category: catMap.get(String(item._id)) || 'General',
      bookings: item.count,
    }));
    data = { services: enriched };
    fallbackAnswer = enriched[0]
      ? `${enriched[0].category} is the most frequently requested service with ${enriched[0].bookings} booking(s).`
      : 'No service bookings recorded yet.';
  } else if (intent === 'CRITICAL_COMPLAINTS_LIST') {
    const critical = await Complaint.find({ priority: 'Critical' })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('title category locationBlock unitNumber status createdAt')
      .lean();
    data = { criticalComplaints: critical };
    fallbackAnswer =
      critical.length > 0
        ? `There are ${critical.length} critical complaint(s), including "${critical[0].title}" in ${critical[0].locationBlock}.`
        : 'There are currently zero critical-priority complaints.';
  } else if (intent === 'BOOKING_STATUS_BREAKDOWN') {
    const agg = await Booking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    data = { bookingStatuses: agg };
    fallbackAnswer =
      agg.length > 0
        ? `Booking statuses: ${agg.map((s) => `${s._id} (${s.count})`).join(', ')}.`
        : 'No bookings recorded yet.';
  } else {
    const [totalBookings, totalComplaints, resolvedComplaints] = await Promise.all([
      Booking.countDocuments({ societyId }),
      Complaint.countDocuments({ societyId }),
      Complaint.countDocuments({ societyId, status: { $in: ['Resolved', 'Closed'] } }),
    ]);
    data = { totalBookings, totalComplaints, resolvedComplaints };
    fallbackAnswer = `Community overview: ${totalBookings} total service bookings and ${totalComplaints} total complaints (${resolvedComplaints} resolved/closed).`;
  }

  if (ai) {
    try {
      const answerResp = await withAiTimeout(
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Admin question: "${question}"\nDatabase query intent: ${intent}\nVerified database results: ${JSON.stringify(data)}\n\nWrite a clear, concise 1-3 sentence management answer citing strictly the verified numbers above.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Answer strictly from the provided verified database results. Never invent records, names, or statistics.',
          },
        }),
        9000
      );
      if (answerResp.text?.trim()) {
        return { intent, answer: answerResp.text.trim(), data, aiSource: 'gemini' };
      }
    } catch {
      // Fallback to deterministic answer
    }
  }

  return { intent, answer: fallbackAnswer, data, aiSource };
}

export interface CustomerSupportTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface CustomerSupportUserContext {
  role: 'resident' | 'vendor' | 'admin';
  firstName?: string;
}

export interface CustomerSupportReplyResult {
  reply: string;
  intent: string;
  confidence: number;
  needsHumanHandoff: boolean;
  handoffReason: string;
  aiSource: 'gemini' | 'handoff';
  aiError?: string;
  aiErrorStatus?: number;
  retryable?: boolean;
}

export function classifyGeminiSupportError(rawErr: string): {
  statusCode: number;
  message: string;
  retryable: boolean;
} {
  const normalized = rawErr.toLowerCase();

  if (normalized.includes('gemini_api_key is not configured')) {
    return {
      statusCode: 503,
      message: 'The AI assistant is not configured right now. Please talk to human support.',
      retryable: false,
    };
  }

  if (
    normalized.includes('api_key_invalid') ||
    normalized.includes('permission_denied') ||
    normalized.includes('403')
  ) {
    return {
      statusCode: 503,
      message: 'The AI assistant is temporarily unavailable. Please talk to human support.',
      retryable: false,
    };
  }

  if (normalized.includes('429') || normalized.includes('resource_exhausted') || normalized.includes('quota')) {
    return {
      statusCode: 429,
      message: 'The AI assistant is temporarily busy due to usage limits. Please retry shortly or talk to human support.',
      retryable: true,
    };
  }

  if (normalized.includes('timed out') || normalized.includes('timeout')) {
    return {
      statusCode: 504,
      message: 'The AI assistant took too long to respond. Please retry or talk to human support.',
      retryable: true,
    };
  }

  if (normalized.includes('503') || normalized.includes('unavailable') || normalized.includes('overloaded')) {
    return {
      statusCode: 503,
      message: 'The AI service is momentarily busy due to high demand. Please retry in a moment or talk to human support.',
      retryable: true,
    };
  }

  if (normalized.includes('404') || normalized.includes('not_found')) {
    return {
      statusCode: 502,
      message: 'The configured AI model is currently unavailable. Please talk to human support.',
      retryable: false,
    };
  }

  return {
    statusCode: 502,
    message: 'AI assistant request failed. Please retry or talk to human support.',
    retryable: true,
  };
}

function parseJsonSupportPayload(rawText: string): Partial<CustomerSupportReplyResult> {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(stripped) as Partial<CustomerSupportReplyResult>;
}

const PUBLIC_CONTEXT_TTL_MS = 60_000;
let cachedPublicContext: { data: Record<string, unknown>; expiresAt: number } | null = null;

async function loadPublicSocietyContext(): Promise<Record<string, unknown>> {
  const now = Date.now();
  if (cachedPublicContext && cachedPublicContext.expiresAt > now) {
    return cachedPublicContext.data;
  }

  const [society, categories, vendors, departments, doctors, tutors, gyms] = await Promise.all([
    Society.findOne({ isActive: true }).select('name address city blocks').lean(),
    ServiceCategory.find({ isActive: true }).select('name description').lean(),
    Vendor.find({ isActive: true })
      .populate('categoryId', 'name')
      .select('businessName description basePrice priceUnit availability.isAvailable availability.days availability.startHour availability.endHour averageRating completedJobs')
      .sort({ averageRating: -1, completedJobs: -1 })
      .limit(12)
      .lean(),
    Department.find({ isActive: true }).select('name code description').lean(),
    Doctor.find({ isActive: true }).select('name specialization availableTimings clinicLocation').limit(8).lean(),
    Tutor.find({ isActive: true }).select('name subjects availableTimings feePerMonth').limit(8).lean(),
    GymClass.find({ isActive: true }).select('gymName className timings membershipDetails facilities').limit(8).lean(),
  ]);

  const context = {
    society: society
      ? {
          name: society.name,
          address: society.address,
          city: society.city,
          blocks: society.blocks,
        }
      : { name: 'Oakridge Residences (SmartSociety)' },
    serviceCategories: categories.map((c) => ({
      name: c.name,
      description: c.description,
    })),
    featuredVendors: vendors.map((v) => {
      const cat = v.categoryId as { name?: string } | undefined;
      return {
        businessName: v.businessName,
        category: cat?.name || 'General',
        basePrice: v.basePrice,
        priceUnit: v.priceUnit,
        isCurrentlyAvailable: v.availability?.isAvailable !== false,
        workingDays: v.availability?.days || [],
        hours: v.availability ? `${v.availability.startHour}-${v.availability.endHour}` : '',
        averageRating: v.averageRating,
      };
    }),
    departments: departments.map((d) => ({
      name: d.name,
      code: d.code,
      scope: d.description,
    })),
    communityDirectory: {
      doctors: doctors.map((d) => ({
        name: d.name,
        specialization: d.specialization,
        timings: d.availableTimings,
        location: d.clinicLocation,
      })),
      tutors: tutors.map((t) => ({
        name: t.name,
        subjects: t.subjects,
        timings: t.availableTimings,
        feePerMonth: t.feePerMonth,
      })),
      gyms: gyms.map((g) => ({
        gymName: g.gymName,
        className: g.className,
        timings: g.timings,
        membershipDetails: g.membershipDetails,
      })),
    },
    portalWorkflows: {
      bookings:
        'Residents sign in to the Resident Portal -> Service Marketplace -> pick a verified vendor -> select a date & time slot. Vendors accept, progress, and complete bookings from the Vendor Portal.',
      complaints:
        'Residents file issues under Resident Portal -> Complaints with optional photo evidence. Our system automatically routes urgent safety hazards (sparks, fire, gas leaks, flooding) as Critical priority.',
      notifications:
        'Automated email notifications via Brevo are ON by default and can be toggled ON/OFF inside Resident Profile, Vendor Profile, or Admin Settings.',
      vendorPortal:
        'Vendors sign in to the Vendor Portal to manage incoming service bookings (Accept, Start Progress, Complete), update availability schedules, adjust pricing, and manage email notification preferences.',
    },
  };

  cachedPublicContext = {
    data: context,
    expiresAt: now + PUBLIC_CONTEXT_TTL_MS,
  };
  return context;
}

export async function generateCustomerSupportReply(params: {
  message: string;
  channel: ChatwootChannelType;
  hasAttachmentsOnly?: boolean;
  recentHistory?: CustomerSupportTurn[];
  userContext?: CustomerSupportUserContext;
}): Promise<CustomerSupportReplyResult> {
  const userMessage = params.message.trim();

  if (params.hasAttachmentsOnly && !userMessage) {
    return {
      reply:
        'Thank you for sharing an attachment. I am connecting you with a SmartSociety support representative so our team can review it directly.',
      intent: 'attachment_handoff',
      confidence: 1,
      needsHumanHandoff: true,
      handoffReason: 'Customer sent an attachment without text.',
      aiSource: 'handoff',
    };
  }

  // Deterministic safety emergency override
  const emergency = detectEmergencyComplaint('', userMessage);
  if (emergency.isEmergency) {
    return {
      reply:
        'This sounds like an urgent safety hazard. If there is active fire, gas leak, or electrical sparking, please move to a safe area immediately. I am transferring this conversation to our SmartSociety support team for urgent follow-up, and residents can also submit a Critical complaint in the Resident Portal.',
      intent: 'emergency_safety',
      confidence: 1,
      needsHumanHandoff: true,
      handoffReason: `Safety emergency keyword detected (${emergency.matchedKeyword}).`,
      aiSource: 'handoff',
    };
  }

  // Deterministic explicit human representative request
  if (detectHumanHandoffRequest(userMessage)) {
    return {
      reply:
        'Of course—I am transferring you to a SmartSociety support representative now. Automated AI replies are paused so a team member can assist you directly.',
      intent: 'human_requested',
      confidence: 1,
      needsHumanHandoff: true,
      handoffReason: 'Customer explicitly requested a human representative.',
      aiSource: 'handoff',
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    const classified = classifyGeminiSupportError('GEMINI_API_KEY is not configured on the server.');
    return {
      reply:
        'Our automated AI support assistant is currently offline. Please click "Talk to Human Support" to chat directly with our SmartSociety team.',
      intent: 'ai_unavailable',
      confidence: 0,
      needsHumanHandoff: true,
      handoffReason: 'GEMINI_API_KEY is not configured.',
      aiSource: 'handoff',
      aiError: classified.message,
      aiErrorStatus: classified.statusCode,
      retryable: classified.retryable,
    };
  }

  try {
    const publicContext = await loadPublicSocietyContext();
    const historyTranscript = (params.recentHistory || [])
      .slice(-8)
      .map((turn) => `${turn.role === 'user' ? 'Customer' : 'Assistant'}: ${turn.text}`)
      .join('\n');

    const userIdentityLine = params.userContext
      ? `Signed-in Portal Role: ${params.userContext.role}${params.userContext.firstName ? ` (First name: ${params.userContext.firstName})` : ''}`
      : 'Signed-in Portal Role: guest visitor (not signed in)';

    const prompt = [
      `Channel: ${params.channel}`,
      userIdentityLine,
      `Authorized SmartSociety Public Context:\n${JSON.stringify(publicContext)}`,
      historyTranscript ? `Recent Conversation History:\n${historyTranscript}` : '',
      `Latest Customer Message:\n"${userMessage}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const supportModel = GEMINI_SUPPORT_MODEL;
    const supportThinkingLevel =
      supportModel === 'gemini-helium' || supportModel === 'gemini-3.5-flash-lite'
        ? ThinkingLevel.MINIMAL
        : ThinkingLevel.LOW;

    const runGeminiCall = (timeoutMs: number) =>
      withAiTimeout(
        ai.models.generateContent({
          model: supportModel,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: supportThinkingLevel },
            systemInstruction: [
              'You are SmartSociety AI Support, the official virtual assistant for Oakridge Residences (SmartSociety).',
              'Answer questions politely, concisely (2-4 short sentences max), and conversationally using ONLY the provided Authorized SmartSociety Public Context.',
              'Tailor portal guidance to the Signed-in Portal Role when provided: guide residents to Resident Portal features (booking services, submitting complaints, viewing directory), guide vendors to Vendor Portal features (managing assigned bookings, availability schedule, pricing, notifications), and invite guests to sign in when an action requires an account.',
              'Help visitors, residents, and vendors with society info, residential blocks, verified service categories & vendors, pricing/availability, doctors, tutors, gyms, how to book services, how to file complaints, and how to manage notification/password settings.',
              'STRICT PRIVACY RULES: Never invent or disclose private resident names, unit numbers, phone numbers, email addresses, private booking statuses, private complaint records, internal admin analytics, or system secrets. If a customer asks for personal account-specific status lookups (e.g., their specific unit bill, exact booking confirmation status, or private dispute), explain that account-specific lookups require portal sign-in or a human support agent, and set needsHumanHandoff=true.',
              'Set needsHumanHandoff=true whenever confidence < 0.6, the customer wants a human agent, the request is an emergency, or you cannot reliably answer from the authorized context.',
              'For WhatsApp channel replies, avoid HTML or markdown links and keep text crisp.',
            ].join(' '),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Concise, polite, public customer support response.',
                },
                intent: {
                  type: Type.STRING,
                  description: 'Short intent label such as services, booking_help, complaint_help, vendor_help, directory, account_help, human_handoff, general.',
                },
                confidence: {
                  type: Type.NUMBER,
                  description: 'Confidence score from 0.0 to 1.0.',
                },
                needsHumanHandoff: {
                  type: Type.BOOLEAN,
                  description: 'True when human agent transfer is required or confidence is low.',
                },
                handoffReason: {
                  type: Type.STRING,
                  description: 'Brief internal reason if needsHumanHandoff is true, otherwise empty string.',
                },
              },
              required: ['reply', 'intent', 'confidence', 'needsHumanHandoff', 'handoffReason'],
            },
          },
        }),
        timeoutMs
      );

    let response;
    try {
      response = await runGeminiCall(16000);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        response = await runGeminiCall(12000);
      } else {
        throw firstErr;
      }
    }

    const parsed = parseJsonSupportPayload(response.text ?? '{}');
    const confidence =
      typeof parsed.confidence === 'number' && !Number.isNaN(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.7;
    const lowConfidence = confidence < 0.55;
    const needsHumanHandoff = Boolean(parsed.needsHumanHandoff) || lowConfidence;
    const rawReply = (parsed.reply || '').trim();

    if (!rawReply) {
      return {
        reply:
          'I want to make sure you get accurate help—please click "Talk to Human Support" so a SmartSociety team member can assist you directly.',
        intent: 'low_confidence_handoff',
        confidence: 0,
        needsHumanHandoff: true,
        handoffReason: 'Gemini returned an empty reply.',
        aiSource: 'handoff',
      };
    }

    return {
      reply: rawReply,
      intent: (parsed.intent || 'general').trim(),
      confidence,
      needsHumanHandoff,
      handoffReason: needsHumanHandoff
        ? (parsed.handoffReason || (lowConfidence ? 'Low AI confidence score.' : 'Escalated by AI assistant.')).trim()
        : '',
      aiSource: 'gemini',
    };
  } catch (err) {
    const rawErr = err instanceof Error ? err.message : 'Gemini API request failed';
    console.error('Gemini customer support reply error:', rawErr);
    const classified = classifyGeminiSupportError(rawErr);
    return {
      reply:
        'I am having trouble completing that request right now. Please click "Talk to Human Support" to connect with a SmartSociety representative.',
      intent: 'ai_error_handoff',
      confidence: 0,
      needsHumanHandoff: true,
      handoffReason: 'Gemini API request failed or timed out.',
      aiSource: 'handoff',
      aiError: classified.message,
      aiErrorStatus: classified.statusCode,
      retryable: classified.retryable,
    };
  }
}
