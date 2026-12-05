import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, GEMINI_MODEL } from '../config/gemini';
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

async function withAiTimeout<T>(promise: Promise<T>, timeoutMs = 9000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI request timed out')), timeoutMs);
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
