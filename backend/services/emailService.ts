import { Society } from '../models/Society';
import { User } from '../models/User';
import type { UserRole } from '../models/User';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export interface EmailRecipient {
  email: string;
  name?: string;
  userId?: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shouldDeliverNotification(options: {
  societyEnabled?: boolean | null;
  userEnabled?: boolean | null;
}): boolean {
  if (options.societyEnabled === false) return false;
  if (options.userEnabled === false) return false;
  return true;
}

function getBrevoConfig(): {
  apiKey: string;
  senderEmail: string;
  senderName: string;
} | null {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!apiKey) return null;
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || 'noreply@smartsociety.edu';
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'SmartSociety';
  return { apiKey, senderEmail, senderName };
}

export function isBrevoConfigured(): boolean {
  return Boolean(getBrevoConfig());
}

function wrapEmailLayout(title: string, bodyHtml: string, footerNote?: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:24px; color:#0f172a;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden;">
        <div style="background:#0f172a; color:#ffffff; padding:18px 24px;">
          <div style="font-size:16px; font-weight:700; letter-spacing:-0.01em;">SmartSociety</div>
          <div style="font-size:12px; color:#94a3b8; margin-top:2px;">Residential Community Management</div>
        </div>
        <div style="padding:24px;">
          <h2 style="margin:0 0 12px; font-size:18px; color:#0f172a;">${escapeHtml(title)}</h2>
          <div style="font-size:14px; line-height:1.6; color:#334155;">
            ${bodyHtml}
          </div>
        </div>
        <div style="background:#f8fafc; border-top:1px solid #e2e8f0; padding:14px 24px; font-size:12px; color:#64748b;">
          ${escapeHtml(
            footerNote ||
              'You can switch email notifications ON or OFF anytime from your SmartSociety profile settings.'
          )}
        </div>
      </div>
    </div>
  `;
}

async function resolveEligibleRecipients(
  societyId: string,
  recipients: EmailRecipient[]
): Promise<Array<{ email: string; name: string }>> {
  const clean = recipients
    .map((r) => ({
      email: r.email?.trim().toLowerCase() || '',
      name: r.name?.trim() || 'SmartSociety Member',
      userId: r.userId,
    }))
    .filter((r) => Boolean(r.email));

  if (clean.length === 0) return [];

  const society = await Society.findById(societyId)
    .select('emailNotificationsEnabled isActive')
    .lean();

  if (society && !shouldDeliverNotification({ societyEnabled: society.emailNotificationsEnabled })) {
    return [];
  }

  const emails = clean.map((r) => r.email);
  const userIds = clean.map((r) => r.userId).filter(Boolean) as string[];
  const userDocs = await User.find({
    $or: [
      ...(userIds.length > 0 ? [{ _id: { $in: userIds } }] : []),
      { email: { $in: emails } },
    ],
  })
    .select('email emailNotificationsEnabled isActive')
    .lean();

  const byId = new Map(userDocs.map((u) => [String(u._id), u]));
  const byEmail = new Map(userDocs.map((u) => [u.email.toLowerCase(), u]));

  const seen = new Set<string>();
  const eligible: Array<{ email: string; name: string }> = [];

  for (const r of clean) {
    if (seen.has(r.email)) continue;
    const matchedUser = (r.userId ? byId.get(r.userId) : undefined) || byEmail.get(r.email);
    if (
      matchedUser &&
      !shouldDeliverNotification({
        societyEnabled: society?.emailNotificationsEnabled,
        userEnabled: matchedUser.emailNotificationsEnabled,
      })
    ) {
      continue;
    }
    seen.add(r.email);
    eligible.push({ email: r.email, name: r.name });
  }

  return eligible;
}

export async function sendTransactionalEmail(params: {
  societyId: string;
  to: EmailRecipient[];
  subject: string;
  htmlContent: string;
  textContent: string;
}): Promise<{ sent: boolean; skipped?: string }> {
  const eligible = await resolveEligibleRecipients(params.societyId, params.to);
  if (eligible.length === 0) {
    return { sent: false, skipped: 'notifications_disabled_or_no_recipients' };
  }

  const config = getBrevoConfig();
  if (!config) {
    console.info(
      `[Brevo] Skipped "${params.subject}" -> ${eligible.map((r) => r.email).join(', ')} (BREVO_API_KEY not set)`
    );
    return { sent: false, skipped: 'missing_brevo_api_key' };
  }

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.apiKey,
      },
      body: JSON.stringify({
        sender: { name: config.senderName, email: config.senderEmail },
        to: eligible,
        subject: params.subject,
        htmlContent: params.htmlContent,
        textContent: params.textContent,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(`[Brevo] API returned ${response.status}: ${errorText.slice(0, 300)}`);
      return { sent: false, skipped: `http_${response.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.warn('[Brevo] Failed to send email:', err instanceof Error ? err.message : err);
    return { sent: false, skipped: 'network_error' };
  }
}

async function getActiveAdminRecipients(societyId: string): Promise<EmailRecipient[]> {
  const admins = await User.find({
    societyId,
    role: 'admin',
    isActive: true,
  })
    .select('_id fullName email')
    .lean();

  return admins.map((a) => ({
    userId: String(a._id),
    email: a.email,
    name: a.fullName,
  }));
}

// 1. Welcome email on resident registration or admin creation
export async function notifyResidentWelcome(params: {
  societyId: string;
  societyName: string;
  email: string;
  fullName: string;
  block: string;
  unitNumber: string;
  temporaryPassword?: string;
}): Promise<void> {
  const credBlock = params.temporaryPassword
    ? `<p><strong>Login Email:</strong> ${escapeHtml(params.email)}<br/><strong>Temporary Password:</strong> ${escapeHtml(params.temporaryPassword)}</p><p>Please sign in and update your password from <em>My Profile</em>.</p>`
    : '';

  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ email: params.email, name: params.fullName }],
    subject: `Welcome to ${params.societyName} — SmartSociety Resident Portal`,
    htmlContent: wrapEmailLayout(
      `Welcome, ${params.fullName}`,
      `<p>Your resident account for <strong>${escapeHtml(params.societyName)}</strong> is now active.</p>
       <p><strong>Assigned Residence:</strong> ${escapeHtml(params.block)}, Unit ${escapeHtml(params.unitNumber)}</p>
       ${credBlock}
       <p>You can book verified community services, report society complaints, and explore community directories anytime.</p>`
    ),
    textContent: `Welcome to ${params.societyName}, ${params.fullName}. Assigned residence: ${params.block}, Unit ${params.unitNumber}.`,
  });
}

// 2. Resident unit assignment update
export async function notifyResidentUnitUpdated(params: {
  societyId: string;
  email: string;
  fullName: string;
  block: string;
  unitNumber: string;
}): Promise<void> {
  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ email: params.email, name: params.fullName }],
    subject: `Residential Unit Updated — ${params.block} · Unit ${params.unitNumber}`,
    htmlContent: wrapEmailLayout(
      'Residential Unit Updated',
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>Society management has updated your assigned residential unit to <strong>${escapeHtml(params.block)}, Unit ${escapeHtml(params.unitNumber)}</strong>.</p>`
    ),
    textContent: `Hello ${params.fullName}, your assigned residential unit has been updated to ${params.block}, Unit ${params.unitNumber}.`,
  });
}

// 3. Resident account removed/deactivated
export async function notifyResidentAccountDeactivated(params: {
  societyId: string;
  email: string;
  fullName: string;
}): Promise<void> {
  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ email: params.email, name: params.fullName }],
    subject: 'SmartSociety Resident Account Deactivated',
    htmlContent: wrapEmailLayout(
      'Resident Account Deactivated',
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>Your SmartSociety resident portal access has been deactivated by society management. If you believe this is an error, please contact your society office.</p>`
    ),
    textContent: `Hello ${params.fullName}, your SmartSociety resident portal access has been deactivated by society management.`,
  });
}

// 4. Vendor onboarded by admin
export async function notifyVendorOnboarded(params: {
  societyId: string;
  email: string;
  businessName: string;
  categoryName: string;
  temporaryPassword?: string;
}): Promise<void> {
  const credHtml = params.temporaryPassword
    ? `<p><strong>Portal Email:</strong> ${escapeHtml(params.email)}<br/><strong>Temporary Password:</strong> ${escapeHtml(params.temporaryPassword)}</p><p>Please sign in and update your password from <em>Vendor Profile</em>.</p>`
    : '';

  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ email: params.email, name: params.businessName }],
    subject: `Vendor Account Created — ${params.businessName}`,
    htmlContent: wrapEmailLayout(
      `Welcome, ${params.businessName}`,
      `<p>Your service provider account has been onboarded under <strong>${escapeHtml(params.categoryName)}</strong>.</p>
       ${credHtml}
       <p>You can now receive resident booking requests, manage your weekly schedule, and track job reviews.</p>`
    ),
    textContent: `Welcome ${params.businessName}. Your SmartSociety vendor account is active under ${params.categoryName}.`,
  });
}

// 5. Vendor account activated / deactivated
export async function notifyVendorAccountStatus(params: {
  societyId: string;
  email: string;
  businessName: string;
  isActive: boolean;
}): Promise<void> {
  const statusLabel = params.isActive ? 'Activated' : 'Deactivated';
  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ email: params.email, name: params.businessName }],
    subject: `Vendor Account ${statusLabel} — ${params.businessName}`,
    htmlContent: wrapEmailLayout(
      `Vendor Account ${statusLabel}`,
      `<p>Hello ${escapeHtml(params.businessName)},</p>
       <p>Your SmartSociety vendor account has been <strong>${escapeHtml(statusLabel.toLowerCase())}</strong> by society management.</p>`
    ),
    textContent: `Hello ${params.businessName}, your SmartSociety vendor account has been ${statusLabel.toLowerCase()}.`,
  });
}

// 6. Password changed security alert
export async function notifyPasswordChanged(params: {
  societyId: string;
  userId: string;
  email: string;
  fullName: string;
}): Promise<void> {
  const timestamp = new Date().toUTCString();
  await sendTransactionalEmail({
    societyId: params.societyId,
    to: [{ userId: params.userId, email: params.email, name: params.fullName }],
    subject: 'Security Alert: Your SmartSociety Password Was Changed',
    htmlContent: wrapEmailLayout(
      'Password Changed',
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>Your SmartSociety account password was changed on <strong>${escapeHtml(timestamp)}</strong>.</p>
       <p>If you did not make this change, contact society management immediately.</p>`
    ),
    textContent: `Hello ${params.fullName}, your SmartSociety password was changed on ${timestamp}.`,
  });
}

// 6b. Security-critical password reset email (ignores optional notification opt-out toggles)
export async function sendPasswordResetEmail(params: {
  email: string;
  fullName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<{ sent: boolean; skipped?: string }> {
  let safeUrl = '';
  try {
    const parsed = new URL(params.resetUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      safeUrl = parsed.toString();
    }
  } catch {
    safeUrl = '';
  }

  if (!safeUrl) {
    console.warn('[Brevo] Refused to send password reset email with invalid reset URL.');
    return { sent: false, skipped: 'invalid_reset_url' };
  }

  const recipientEmail = params.email.trim().toLowerCase();
  const recipientName = params.fullName.trim() || 'SmartSociety Member';
  if (!recipientEmail) {
    return { sent: false, skipped: 'missing_recipient' };
  }

  const config = getBrevoConfig();
  if (!config) {
    console.info('[Brevo] Skipped password reset email (BREVO_API_KEY not set).');
    return { sent: false, skipped: 'missing_brevo_api_key' };
  }

  const subject = 'Reset Your SmartSociety Password';
  const htmlContent = wrapEmailLayout(
    'Password Reset Request',
    `<p>Hello ${escapeHtml(recipientName)},</p>
     <p>We received a request to reset the password for your SmartSociety account. Click the button below to choose a new password:</p>
     <p style="margin:24px 0;">
       <a href="${escapeHtml(safeUrl)}" style="display:inline-block; background:#1B4332; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:12px 22px; border-radius:10px;">
         Reset Password
       </a>
     </p>
     <p>This link will expire in <strong>${escapeHtml(params.expiresInMinutes)} minutes</strong> and can only be used once.</p>
     <p style="word-break:break-all; font-size:12px; color:#64748b;">
       If the button does not work, copy and paste this link into your browser:<br/>
       ${escapeHtml(safeUrl)}
     </p>
     <p style="margin-top:16px;">If you did not request a password reset, you can safely ignore this email—your current password will remain unchanged.</p>`,
    'This is an automated security email from SmartSociety.'
  );
  const textContent = [
    `Hello ${recipientName},`,
    '',
    'We received a request to reset the password for your SmartSociety account.',
    `Reset your password using this link (expires in ${params.expiresInMinutes} minutes and works once):`,
    safeUrl,
    '',
    'If you did not request a password reset, please ignore this email.',
  ].join('\n');

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.apiKey,
      },
      body: JSON.stringify({
        sender: { name: config.senderName, email: config.senderEmail },
        to: [{ email: recipientEmail, name: recipientName }],
        subject,
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(`[Brevo] Password reset API returned ${response.status}: ${errorText.slice(0, 300)}`);
      return { sent: false, skipped: `http_${response.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.warn('[Brevo] Failed to send password reset email:', err instanceof Error ? err.message : err);
    return { sent: false, skipped: 'network_error' };
  }
}


// 7. New booking created (Vendor + Resident)
export async function notifyBookingCreated(params: {
  societyId: string;
  residentEmail: string;
  residentName: string;
  residentBlock: string;
  residentUnit: string;
  vendorEmail: string;
  vendorName: string;
  categoryName: string;
  scheduledDate: string;
  timeSlot: string;
  problemDescription: string;
  estimatedPrice: number;
}): Promise<void> {
  await Promise.all([
    sendTransactionalEmail({
      societyId: params.societyId,
      to: [{ email: params.vendorEmail, name: params.vendorName }],
      subject: `New Service Request: ${params.categoryName} (${params.scheduledDate})`,
      htmlContent: wrapEmailLayout(
        'New Service Booking Request',
        `<p>Hello ${escapeHtml(params.vendorName)},</p>
         <p>You have received a new service booking request awaiting your acceptance:</p>
         <ul>
           <li><strong>Resident:</strong> ${escapeHtml(params.residentName)} (${escapeHtml(params.residentBlock)}, Unit ${escapeHtml(params.residentUnit)})</li>
           <li><strong>Schedule:</strong> ${escapeHtml(params.scheduledDate)} · ${escapeHtml(params.timeSlot)}</li>
           <li><strong>Estimated Base Rate:</strong> PKR ${escapeHtml(params.estimatedPrice)}</li>
           <li><strong>Issue:</strong> ${escapeHtml(params.problemDescription)}</li>
         </ul>
         <p>Log in to your Vendor Portal to accept or decline this request.</p>`
      ),
      textContent: `New booking from ${params.residentName} (${params.residentBlock}, Unit ${params.residentUnit}) for ${params.scheduledDate} ${params.timeSlot}.`,
    }),
    sendTransactionalEmail({
      societyId: params.societyId,
      to: [{ email: params.residentEmail, name: params.residentName }],
      subject: `Booking Request Submitted — ${params.vendorName}`,
      htmlContent: wrapEmailLayout(
        'Booking Request Submitted',
        `<p>Hello ${escapeHtml(params.residentName)},</p>
         <p>Your service request with <strong>${escapeHtml(params.vendorName)}</strong> (${escapeHtml(params.categoryName)}) has been submitted and is currently <strong>Pending</strong> vendor confirmation.</p>
         <p><strong>Scheduled For:</strong> ${escapeHtml(params.scheduledDate)} · ${escapeHtml(params.timeSlot)}</p>`
      ),
      textContent: `Your booking request with ${params.vendorName} for ${params.scheduledDate} (${params.timeSlot}) has been submitted.`,
    }),
  ]);
}

// 8. Booking status transitions
export async function notifyBookingStatusChanged(params: {
  societyId: string;
  previousStatus: string;
  nextStatus: string;
  actorRole: UserRole;
  residentEmail: string;
  residentName: string;
  vendorEmail: string;
  vendorName: string;
  vendorPhone?: string;
  scheduledDate: string;
  timeSlot: string;
  vendorNotes?: string;
  cancellationReason?: string;
}): Promise<void> {
  if (params.previousStatus === params.nextStatus) return;

  const notesHtml = params.vendorNotes
    ? `<p><strong>Vendor Note:</strong> ${escapeHtml(params.vendorNotes)}</p>`
    : '';
  const cancelHtml = params.cancellationReason
    ? `<p><strong>Cancellation Reason:</strong> ${escapeHtml(params.cancellationReason)}</p>`
    : '';

  const tasks: Promise<unknown>[] = [];

  // Resident cancelled -> notify Vendor
  if (params.nextStatus === 'Cancelled' && params.actorRole === 'resident') {
    tasks.push(
      sendTransactionalEmail({
        societyId: params.societyId,
        to: [{ email: params.vendorEmail, name: params.vendorName }],
        subject: `Booking Cancelled — ${params.scheduledDate} (${params.timeSlot})`,
        htmlContent: wrapEmailLayout(
          'Service Booking Cancelled',
          `<p>Hello ${escapeHtml(params.vendorName)},</p>
           <p>Resident <strong>${escapeHtml(params.residentName)}</strong> has cancelled the booking scheduled for <strong>${escapeHtml(params.scheduledDate)} · ${escapeHtml(params.timeSlot)}</strong>.</p>
           ${cancelHtml}`
        ),
        textContent: `Booking for ${params.scheduledDate} (${params.timeSlot}) was cancelled by ${params.residentName}.`,
      })
    );
  } else {
    // Vendor or Admin updated status -> notify Resident
    const actionHint =
      params.nextStatus === 'Completed'
        ? '<p>You can now rate and review this service from <em>My Bookings</em>.</p>'
        : params.nextStatus === 'Accepted' && params.vendorPhone
        ? `<p><strong>Vendor Contact:</strong> ${escapeHtml(params.vendorPhone)}</p>`
        : '';

    tasks.push(
      sendTransactionalEmail({
        societyId: params.societyId,
        to: [{ email: params.residentEmail, name: params.residentName }],
        subject: `Booking ${params.nextStatus} — ${params.vendorName}`,
        htmlContent: wrapEmailLayout(
          `Booking ${params.nextStatus}`,
          `<p>Hello ${escapeHtml(params.residentName)},</p>
           <p>Your booking with <strong>${escapeHtml(params.vendorName)}</strong> (${escapeHtml(params.scheduledDate)} · ${escapeHtml(params.timeSlot)}) is now <strong>${escapeHtml(params.nextStatus)}</strong>.</p>
           ${notesHtml}${cancelHtml}${actionHint}`
        ),
        textContent: `Your booking with ${params.vendorName} (${params.scheduledDate} ${params.timeSlot}) is now ${params.nextStatus}.`,
      })
    );

    if (params.actorRole === 'admin') {
      tasks.push(
        sendTransactionalEmail({
          societyId: params.societyId,
          to: [{ email: params.vendorEmail, name: params.vendorName }],
          subject: `Admin Updated Booking to ${params.nextStatus}`,
          htmlContent: wrapEmailLayout(
            `Booking Status Updated to ${params.nextStatus}`,
            `<p>Hello ${escapeHtml(params.vendorName)},</p>
             <p>Society management updated the booking for <strong>${escapeHtml(params.residentName)}</strong> (${escapeHtml(params.scheduledDate)} · ${escapeHtml(params.timeSlot)}) to <strong>${escapeHtml(params.nextStatus)}</strong>.</p>
             ${notesHtml}${cancelHtml}`
          ),
          textContent: `Management updated the booking for ${params.residentName} (${params.scheduledDate}) to ${params.nextStatus}.`,
        })
      );
    }
  }

  await Promise.all(tasks);
}

// 9. Complaint created + department routing + critical emergency escalation
export async function notifyComplaintSubmitted(params: {
  societyId: string;
  complaintId: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  isEmergencyFlagged: boolean;
  locationBlock: string;
  unitNumber: string;
  residentEmail: string;
  residentName: string;
  departmentName?: string;
  departmentEmail?: string;
}): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  // Confirmation to resident
  tasks.push(
    sendTransactionalEmail({
      societyId: params.societyId,
      to: [{ email: params.residentEmail, name: params.residentName }],
      subject: `Complaint Logged (${params.priority}): ${params.title}`,
      htmlContent: wrapEmailLayout(
        'Complaint Received',
        `<p>Hello ${escapeHtml(params.residentName)},</p>
         <p>Your complaint has been recorded and triaged:</p>
         <ul>
           <li><strong>Title:</strong> ${escapeHtml(params.title)}</li>
           <li><strong>Category:</strong> ${escapeHtml(params.category)}</li>
           <li><strong>Priority:</strong> ${escapeHtml(params.priority)}${params.isEmergencyFlagged ? ' (Emergency Flagged)' : ''}</li>
           <li><strong>Location:</strong> ${escapeHtml(params.locationBlock)}, Unit ${escapeHtml(params.unitNumber)}</li>
           ${params.departmentName ? `<li><strong>Routed Department:</strong> ${escapeHtml(params.departmentName)}</li>` : ''}
         </ul>`
      ),
      textContent: `Complaint "${params.title}" logged with priority ${params.priority}.`,
    })
  );

  // Route notification to matched department
  if (params.departmentEmail) {
    tasks.push(
      sendTransactionalEmail({
        societyId: params.societyId,
        to: [{ email: params.departmentEmail, name: params.departmentName || 'Department Head' }],
        subject: `[${params.priority}] New Assigned Complaint: ${params.title}`,
        htmlContent: wrapEmailLayout(
          `New Complaint Assigned to ${params.departmentName || 'Department'}`,
          `<p>A new residential complaint has been routed to your department:</p>
           <ul>
             <li><strong>Title:</strong> ${escapeHtml(params.title)}</li>
             <li><strong>Category / Priority:</strong> ${escapeHtml(params.category)} · ${escapeHtml(params.priority)}</li>
             <li><strong>Location:</strong> ${escapeHtml(params.locationBlock)}, Unit ${escapeHtml(params.unitNumber)}</li>
             <li><strong>Resident:</strong> ${escapeHtml(params.residentName)}</li>
           </ul>
           <p><strong>Details:</strong> ${escapeHtml(params.description)}</p>`
        ),
        textContent: `New ${params.priority} complaint "${params.title}" assigned from ${params.locationBlock} Unit ${params.unitNumber}.`,
      })
    );
  }

  // Immediate admin escalation for Critical / Emergency safety complaints
  if (params.isEmergencyFlagged || params.priority === 'Critical') {
    const admins = await getActiveAdminRecipients(params.societyId);
    if (admins.length > 0) {
      tasks.push(
        sendTransactionalEmail({
          societyId: params.societyId,
          to: admins,
          subject: `[CRITICAL EMERGENCY] ${params.title} — ${params.locationBlock}`,
          htmlContent: wrapEmailLayout(
            'Critical Safety Complaint Alert',
            `<p><strong style="color:#b91c1c;">Immediate management attention required.</strong></p>
             <ul>
               <li><strong>Title:</strong> ${escapeHtml(params.title)}</li>
               <li><strong>Location:</strong> ${escapeHtml(params.locationBlock)}, Unit ${escapeHtml(params.unitNumber)}</li>
               <li><strong>Category:</strong> ${escapeHtml(params.category)}</li>
               <li><strong>Reported By:</strong> ${escapeHtml(params.residentName)} (${escapeHtml(params.residentEmail)})</li>
             </ul>
             <p><strong>Description:</strong> ${escapeHtml(params.description)}</p>`
          ),
          textContent: `CRITICAL ALERT: "${params.title}" reported at ${params.locationBlock}, Unit ${params.unitNumber} by ${params.residentName}.`,
        })
      );
    }
  }

  await Promise.all(tasks);
}

// 10. Complaint updated / assigned / resolved by Admin
export async function notifyComplaintUpdated(params: {
  societyId: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  locationBlock: string;
  unitNumber: string;
  adminNotes?: string;
  residentEmail: string;
  residentName: string;
  departmentName?: string;
  departmentEmail?: string;
  departmentChanged: boolean;
  statusOrNotesChanged: boolean;
}): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (params.departmentChanged && params.departmentEmail) {
    tasks.push(
      sendTransactionalEmail({
        societyId: params.societyId,
        to: [{ email: params.departmentEmail, name: params.departmentName || 'Department Head' }],
        subject: `Complaint Assigned (${params.priority}): ${params.title}`,
        htmlContent: wrapEmailLayout(
          `Complaint Assigned to ${params.departmentName || 'Department'}`,
          `<p>Society management has assigned a complaint to your department:</p>
           <ul>
             <li><strong>Title:</strong> ${escapeHtml(params.title)}</li>
             <li><strong>Category / Priority:</strong> ${escapeHtml(params.category)} · ${escapeHtml(params.priority)}</li>
             <li><strong>Status:</strong> ${escapeHtml(params.status)}</li>
             <li><strong>Location:</strong> ${escapeHtml(params.locationBlock)}, Unit ${escapeHtml(params.unitNumber)}</li>
           </ul>
           ${params.adminNotes ? `<p><strong>Management Notes:</strong> ${escapeHtml(params.adminNotes)}</p>` : ''}`
        ),
        textContent: `Complaint "${params.title}" (${params.priority}) assigned to ${params.departmentName}.`,
      })
    );
  }

  if (params.statusOrNotesChanged || params.departmentChanged) {
    tasks.push(
      sendTransactionalEmail({
        societyId: params.societyId,
        to: [{ email: params.residentEmail, name: params.residentName }],
        subject: `Complaint Update (${params.status}): ${params.title}`,
        htmlContent: wrapEmailLayout(
          `Complaint Status: ${params.status}`,
          `<p>Hello ${escapeHtml(params.residentName)},</p>
           <p>Your complaint <strong>"${escapeHtml(params.title)}"</strong> has an update from society management:</p>
           <ul>
             <li><strong>Status:</strong> ${escapeHtml(params.status)}</li>
             <li><strong>Priority:</strong> ${escapeHtml(params.priority)}</li>
             ${params.departmentName ? `<li><strong>Assigned Department:</strong> ${escapeHtml(params.departmentName)}</li>` : ''}
           </ul>
           ${params.adminNotes ? `<p><strong>Management Notes:</strong> ${escapeHtml(params.adminNotes)}</p>` : ''}`
        ),
        textContent: `Your complaint "${params.title}" is now ${params.status}.`,
      })
    );
  }

  await Promise.all(tasks);
}

// 11. Review received (Vendor + low-rating quality alert to Admin)
export async function notifyReviewReceived(params: {
  societyId: string;
  vendorEmail: string;
  vendorName: string;
  residentName: string;
  rating: number;
  comment: string;
  averageRating: number;
  totalReviews: number;
}): Promise<void> {
  const tasks: Promise<unknown>[] = [
    sendTransactionalEmail({
      societyId: params.societyId,
      to: [{ email: params.vendorEmail, name: params.vendorName }],
      subject: `New ${params.rating}-Star Review Received — ${params.vendorName}`,
      htmlContent: wrapEmailLayout(
        'New Resident Review',
        `<p>Hello ${escapeHtml(params.vendorName)},</p>
         <p><strong>${escapeHtml(params.residentName)}</strong> rated your completed job <strong>${escapeHtml(params.rating)} / 5 ★</strong>.</p>
         <blockquote style="margin:12px 0; padding:10px 14px; background:#f8fafc; border-left:3px solid #0f172a;">
           ${escapeHtml(params.comment)}
         </blockquote>
         <p><strong>Updated Rating:</strong> ${escapeHtml(params.averageRating.toFixed(1))} ★ (${escapeHtml(params.totalReviews)} total reviews)</p>`
      ),
      textContent: `${params.residentName} left a ${params.rating}/5 review: "${params.comment}".`,
    }),
  ];

  if (params.rating <= 2) {
    const admins = await getActiveAdminRecipients(params.societyId);
    if (admins.length > 0) {
      tasks.push(
        sendTransactionalEmail({
          societyId: params.societyId,
          to: admins,
          subject: `Low Vendor Rating Alert (${params.rating}★) — ${params.vendorName}`,
          htmlContent: wrapEmailLayout(
            'Low Service Rating Alert',
            `<p>Resident <strong>${escapeHtml(params.residentName)}</strong> submitted a <strong>${escapeHtml(params.rating)} / 5 ★</strong> rating for vendor <strong>${escapeHtml(params.vendorName)}</strong>.</p>
             <p><strong>Review Comment:</strong> ${escapeHtml(params.comment)}</p>`
          ),
          textContent: `Low rating (${params.rating}/5) submitted for ${params.vendorName} by ${params.residentName}.`,
        })
      );
    }
  }

  await Promise.all(tasks);
}
