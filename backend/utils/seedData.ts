import bcrypt from 'bcryptjs';
import { Society } from '../models/Society';
import { User } from '../models/User';
import { Unit } from '../models/Unit';
import { Resident } from '../models/Resident';
import { ServiceCategory } from '../models/ServiceCategory';
import { Vendor } from '../models/Vendor';
import { Department } from '../models/Department';
import { Booking } from '../models/Booking';
import { Complaint } from '../models/Complaint';
import { Review } from '../models/Review';
import { Doctor } from '../models/Doctor';
import { Tutor } from '../models/Tutor';
import { GymClass } from '../models/GymClass';

export async function ensureSeedData(): Promise<void> {
  const existingSociety = await Society.findOne({ code: 'OAKRIDGE' });
  if (existingSociety) {
    return;
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD?.trim() || 'SmartSociety@2026';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const society = await Society.create({
    name: 'Oakridge Residences',
    code: 'OAKRIDGE',
    address: '450 Oakridge Boulevard, North District',
    city: 'Lahore',
    blocks: ['Block A', 'Block B', 'Block C'],
    isActive: true,
  });

  // 1. Units across Blocks A, B, C (both occupied and vacant for new registrations)
  const units = await Unit.insertMany([
    { societyId: society._id, block: 'Block A', unitNumber: 'A-101', floor: 1, unitType: 'Apartment', address: 'Block A, Unit A-101, Oakridge Residences', occupancyStatus: 'occupied' },
    { societyId: society._id, block: 'Block A', unitNumber: 'A-204', floor: 2, unitType: 'Apartment', address: 'Block A, Unit A-204, Oakridge Residences', occupancyStatus: 'occupied' },
    { societyId: society._id, block: 'Block A', unitNumber: 'A-305', floor: 3, unitType: 'Penthouse', address: 'Block A, Unit A-305, Oakridge Residences', occupancyStatus: 'vacant' },
    { societyId: society._id, block: 'Block B', unitNumber: 'B-102', floor: 1, unitType: 'Apartment', address: 'Block B, Unit B-102, Oakridge Residences', occupancyStatus: 'occupied' },
    { societyId: society._id, block: 'Block B', unitNumber: 'B-208', floor: 2, unitType: 'Townhouse', address: 'Block B, Unit B-208, Oakridge Residences', occupancyStatus: 'vacant' },
    { societyId: society._id, block: 'Block C', unitNumber: 'C-104', floor: 1, unitType: 'Apartment', address: 'Block C, Unit C-104, Oakridge Residences', occupancyStatus: 'occupied' },
    { societyId: society._id, block: 'Block C', unitNumber: 'C-301', floor: 3, unitType: 'Studio', address: 'Block C, Unit C-301, Oakridge Residences', occupancyStatus: 'vacant' },
  ]);

  // 2. Service Categories
  const categories = await ServiceCategory.insertMany([
    { societyId: society._id, name: 'Plumbing', slug: 'plumbing', description: 'Pipe repairs, leak sealing, drain cleaning, and bathroom fixtures.', icon: 'Droplets' },
    { societyId: society._id, name: 'Electrical services', slug: 'electrical-services', description: 'Wiring diagnostics, breaker panels, switches, lighting, and fans.', icon: 'Zap' },
    { societyId: society._id, name: 'Cleaning', slug: 'cleaning', description: 'Deep home sanitization, sofa shampooing, and window cleaning.', icon: 'Sparkles' },
    { societyId: society._id, name: 'Maid services', slug: 'maid-services', description: 'Daily housekeeping, laundry assistance, and kitchen upkeep.', icon: 'Home' },
    { societyId: society._id, name: 'AC repair', slug: 'ac-repair', description: 'Split & inverter AC servicing, gas refilling, and cooling diagnostics.', icon: 'Wind' },
    { societyId: society._id, name: 'Carpentry', slug: 'carpentry', description: 'Door alignment, cabinet hinges, locks, and custom woodwork.', icon: 'Hammer' },
    { societyId: society._id, name: 'Painting', slug: 'painting', description: 'Interior wall repainting, damp-proofing, and touch-ups.', icon: 'Paintbrush' },
    { societyId: society._id, name: 'General maintenance', slug: 'general-maintenance', description: 'Handyman tasks, mounting, and multi-trade apartment repairs.', icon: 'Wrench' },
  ]);

  const catMap = new Map(categories.map((c) => [c.name, c]));

  // 3. Departments
  const departments = await Department.insertMany([
    { societyId: society._id, name: 'Electrical Department', code: 'ELEC', description: 'Power distribution, transformers, streetlights, and circuit safety.', headName: 'Tariq Mehmood', contactEmail: 'elec@smartsociety.edu' },
    { societyId: society._id, name: 'Water & Plumbing Department', code: 'WATR', description: 'Overhead tanks, supply lines, sewage, and pressure pumps.', headName: 'Kamran Siddiqui', contactEmail: 'water@smartsociety.edu' },
    { societyId: society._id, name: 'Security & Surveillance', code: 'SECU', description: 'Main gate access, CCTV monitoring, and night patrols.', headName: 'Col. (R) Farooq', contactEmail: 'security@smartsociety.edu' },
    { societyId: society._id, name: 'Sanitation & Waste', code: 'WAST', description: 'Daily garbage collection, recycling, and common-area hygiene.', headName: 'Nadia Parveen', contactEmail: 'waste@smartsociety.edu' },
    { societyId: society._id, name: 'Civil & Roads', code: 'CIVL', description: 'Road surfacing, sidewalks, drainage grates, and parking bays.', headName: 'Engr. Bilal Raza', contactEmail: 'civil@smartsociety.edu' },
    { societyId: society._id, name: 'General Maintenance', code: 'GENM', description: 'Elevators, parks, community hall, and general facility upkeep.', headName: 'Saad Qureshi', contactEmail: 'maintenance@smartsociety.edu' },
  ]);

  const deptMap = new Map(departments.map((d) => [d.name, d]));

  // 4. Users: Admin + 4 Residents + 6 Vendors
  await User.create({
    societyId: society._id,
    fullName: 'Ayesha Malik',
    email: 'admin@smartsociety.edu',
    passwordHash,
    phone: '+92-300-1110001',
    role: 'admin',
  });

  const residentUsers = await User.insertMany([
    { societyId: society._id, fullName: 'Hassan Raza', email: 'resident@smartsociety.edu', passwordHash, phone: '+92-300-2220001', role: 'resident' },
    { societyId: society._id, fullName: 'Sana Tariq', email: 'sana.tariq@smartsociety.edu', passwordHash, phone: '+92-300-2220002', role: 'resident' },
    { societyId: society._id, fullName: 'Omar Farooq', email: 'omar.farooq@smartsociety.edu', passwordHash, phone: '+92-300-2220003', role: 'resident' },
    { societyId: society._id, fullName: 'Zainab Ali', email: 'zainab.ali@smartsociety.edu', passwordHash, phone: '+92-300-2220004', role: 'resident' },
  ]);

  const residents = await Resident.insertMany([
    { societyId: society._id, userId: residentUsers[0]._id, unitId: units[0]._id, fullName: 'Hassan Raza', email: 'resident@smartsociety.edu', phone: '+92-300-2220001', address: units[0].address, block: units[0].block, unitNumber: units[0].unitNumber },
    { societyId: society._id, userId: residentUsers[1]._id, unitId: units[1]._id, fullName: 'Sana Tariq', email: 'sana.tariq@smartsociety.edu', phone: '+92-300-2220002', address: units[1].address, block: units[1].block, unitNumber: units[1].unitNumber },
    { societyId: society._id, userId: residentUsers[2]._id, unitId: units[3]._id, fullName: 'Omar Farooq', email: 'omar.farooq@smartsociety.edu', phone: '+92-300-2220003', address: units[3].address, block: units[3].block, unitNumber: units[3].unitNumber },
    { societyId: society._id, userId: residentUsers[3]._id, unitId: units[5]._id, fullName: 'Zainab Ali', email: 'zainab.ali@smartsociety.edu', phone: '+92-300-2220004', address: units[5].address, block: units[5].block, unitNumber: units[5].unitNumber },
  ]);

  const vendorUsers = await User.insertMany([
    { societyId: society._id, fullName: 'Usman Plumbing Works', email: 'vendor@smartsociety.edu', passwordHash, phone: '+92-301-3330001', role: 'vendor' },
    { societyId: society._id, fullName: 'SparkSafe Electricals', email: 'sparksafe@smartsociety.edu', passwordHash, phone: '+92-301-3330002', role: 'vendor' },
    { societyId: society._id, fullName: 'CoolBreeze HVAC Care', email: 'coolbreeze@smartsociety.edu', passwordHash, phone: '+92-301-3330003', role: 'vendor' },
    { societyId: society._id, fullName: 'PureHome Deep Cleaners', email: 'purehome@smartsociety.edu', passwordHash, phone: '+92-301-3330004', role: 'vendor' },
    { societyId: society._id, fullName: 'OakCraft Carpentry', email: 'oakcraft@smartsociety.edu', passwordHash, phone: '+92-301-3330005', role: 'vendor' },
    { societyId: society._id, fullName: 'RapidFlow Pipe Masters', email: 'rapidflow@smartsociety.edu', passwordHash, phone: '+92-301-3330006', role: 'vendor' },
  ]);

  const vendors = await Vendor.insertMany([
    {
      societyId: society._id,
      userId: vendorUsers[0]._id,
      categoryId: catMap.get('Plumbing')!._id,
      businessName: 'Usman Plumbing Works',
      description: 'Certified residential plumbing specialist for kitchen sinks, concealed leaks, pressure pumps, and bathroom fittings.',
      contactPhone: '+92-301-3330001',
      contactEmail: 'vendor@smartsociety.edu',
      basePrice: 1200,
      priceUnit: 'PKR / visit',
      availability: { isAvailable: true, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startHour: '08:00', endHour: '20:00' },
      averageRating: 4.8,
      totalReviews: 2,
      completedJobs: 28,
      isActive: true,
    },
    {
      societyId: society._id,
      userId: vendorUsers[1]._id,
      categoryId: catMap.get('Electrical services')!._id,
      businessName: 'SparkSafe Electricals',
      description: 'Licensed residential electricians for distribution boards, UPS wiring, ceiling fans, and smart switches.',
      contactPhone: '+92-301-3330002',
      contactEmail: 'sparksafe@smartsociety.edu',
      basePrice: 1500,
      priceUnit: 'PKR / visit',
      availability: { isAvailable: true, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startHour: '08:00', endHour: '22:00' },
      averageRating: 4.9,
      totalReviews: 1,
      completedJobs: 34,
      isActive: true,
    },
    {
      societyId: society._id,
      userId: vendorUsers[2]._id,
      categoryId: catMap.get('AC repair')!._id,
      businessName: 'CoolBreeze HVAC Care',
      description: 'Inverter AC servicing, refrigerant recharge, PCB diagnostics, and seasonal jet-wash cleaning.',
      contactPhone: '+92-301-3330003',
      contactEmail: 'coolbreeze@smartsociety.edu',
      basePrice: 2200,
      priceUnit: 'PKR / unit',
      availability: { isAvailable: true, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startHour: '09:00', endHour: '19:00' },
      averageRating: 4.6,
      totalReviews: 1,
      completedJobs: 19,
      isActive: true,
    },
    {
      societyId: society._id,
      userId: vendorUsers[3]._id,
      categoryId: catMap.get('Cleaning')!._id,
      businessName: 'PureHome Deep Cleaners',
      description: 'Eco-friendly apartment deep cleaning, sofa extraction, kitchen degreasing, and balcony wash.',
      contactPhone: '+92-301-3330004',
      contactEmail: 'purehome@smartsociety.edu',
      basePrice: 3500,
      priceUnit: 'PKR / session',
      availability: { isAvailable: true, days: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startHour: '09:00', endHour: '18:00' },
      averageRating: 4.7,
      totalReviews: 1,
      completedJobs: 15,
      isActive: true,
    },
    {
      societyId: society._id,
      userId: vendorUsers[4]._id,
      categoryId: catMap.get('Carpentry')!._id,
      businessName: 'OakCraft Carpentry',
      description: 'Precision door alignment, mortise locks, kitchen cabinet hinges, and wardrobe drawer tracks.',
      contactPhone: '+92-301-3330005',
      contactEmail: 'oakcraft@smartsociety.edu',
      basePrice: 1400,
      priceUnit: 'PKR / visit',
      availability: { isAvailable: false, days: ['Mon', 'Wed', 'Fri'], startHour: '10:00', endHour: '17:00' },
      averageRating: 4.4,
      totalReviews: 0,
      completedJobs: 11,
      isActive: true,
    },
    {
      societyId: society._id,
      userId: vendorUsers[5]._id,
      categoryId: catMap.get('Plumbing')!._id,
      businessName: 'RapidFlow Pipe Masters',
      description: 'Affordable drainage unblocking, mixer tap replacement, and tank float valve installation.',
      contactPhone: '+92-301-3330006',
      contactEmail: 'rapidflow@smartsociety.edu',
      basePrice: 950,
      priceUnit: 'PKR / visit',
      availability: { isAvailable: true, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startHour: '09:00', endHour: '18:00' },
      averageRating: 4.3,
      totalReviews: 0,
      completedJobs: 12,
      isActive: true,
    },
  ]);

  // 5. Bookings across multiple months for realistic analytics + active workflows
  const now = new Date();
  const monthsAgo = (m: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() - m);
    return d;
  };

  const bookings = await Booking.insertMany([
    {
      societyId: society._id,
      residentId: residents[0]._id,
      vendorId: vendors[0]._id,
      categoryId: catMap.get('Plumbing')!._id,
      problemDescription: 'Bathroom sink drain trap leaking under the vanity cabinet.',
      aiDetectedCategory: 'Plumbing',
      scheduledDate: '2026-10-14',
      timeSlot: '10:00 - 12:00',
      estimatedPrice: 1200,
      status: 'Completed',
      vendorNotes: 'Replaced P-trap gasket and tested pressure.',
      hasReview: true,
      createdAt: monthsAgo(2),
      updatedAt: monthsAgo(2),
    },
    {
      societyId: society._id,
      residentId: residents[1]._id,
      vendorId: vendors[0]._id,
      categoryId: catMap.get('Plumbing')!._id,
      problemDescription: 'Low hot-water pressure in master bathroom shower.',
      aiDetectedCategory: 'Plumbing',
      scheduledDate: '2026-11-08',
      timeSlot: '14:00 - 16:00',
      estimatedPrice: 1200,
      status: 'Completed',
      vendorNotes: 'Cleared sediment from thermostatic cartridge.',
      hasReview: true,
      createdAt: monthsAgo(1),
      updatedAt: monthsAgo(1),
    },
    {
      societyId: society._id,
      residentId: residents[0]._id,
      vendorId: vendors[1]._id,
      categoryId: catMap.get('Electrical services')!._id,
      problemDescription: 'Install smart dimmer switch in living room and inspect UPS socket.',
      aiDetectedCategory: 'Electrical services',
      scheduledDate: '2026-11-12',
      timeSlot: '16:00 - 18:00',
      estimatedPrice: 1500,
      status: 'Completed',
      vendorNotes: 'Dimmer installed and load tested.',
      hasReview: true,
      createdAt: monthsAgo(1),
      updatedAt: monthsAgo(1),
    },
    {
      societyId: society._id,
      residentId: residents[2]._id,
      vendorId: vendors[2]._id,
      categoryId: catMap.get('AC repair')!._id,
      problemDescription: 'Bedroom split AC blowing warm air and displaying E4 error.',
      aiDetectedCategory: 'AC repair',
      scheduledDate: '2026-11-18',
      timeSlot: '11:00 - 13:00',
      estimatedPrice: 2200,
      status: 'Completed',
      vendorNotes: 'Cleaned condenser coils and topped up refrigerant.',
      hasReview: true,
      createdAt: monthsAgo(1),
      updatedAt: monthsAgo(1),
    },
    {
      societyId: society._id,
      residentId: residents[3]._id,
      vendorId: vendors[3]._id,
      categoryId: catMap.get('Cleaning')!._id,
      problemDescription: 'Full apartment deep clean before family guests arrive.',
      aiDetectedCategory: 'Cleaning',
      scheduledDate: '2026-11-22',
      timeSlot: '09:00 - 12:00',
      estimatedPrice: 3500,
      status: 'Completed',
      vendorNotes: 'Completed deep steam clean across 3 rooms.',
      hasReview: true,
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
    {
      societyId: society._id,
      residentId: residents[0]._id,
      vendorId: vendors[0]._id,
      categoryId: catMap.get('Plumbing')!._id,
      problemDescription: 'Kitchen faucet swivel joint dripping continuously.',
      aiDetectedCategory: 'Plumbing',
      scheduledDate: '2026-12-08',
      timeSlot: '10:00 - 12:00',
      estimatedPrice: 1200,
      status: 'Pending',
      hasReview: false,
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
    {
      societyId: society._id,
      residentId: residents[2]._id,
      vendorId: vendors[0]._id,
      categoryId: catMap.get('Plumbing')!._id,
      problemDescription: 'Flush tank valve keeps running after use.',
      aiDetectedCategory: 'Plumbing',
      scheduledDate: '2026-12-09',
      timeSlot: '14:00 - 16:00',
      estimatedPrice: 1200,
      status: 'Accepted',
      vendorNotes: 'Bringing dual-flush valve replacement kit.',
      hasReview: false,
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
  ]);

  // 6. Reviews for completed bookings
  await Review.insertMany([
    {
      societyId: society._id,
      bookingId: bookings[0]._id,
      residentId: residents[0]._id,
      vendorId: vendors[0]._id,
      rating: 5,
      comment: 'Arrived right on schedule, fixed the sink trap cleanly, and left no mess behind.',
    },
    {
      societyId: society._id,
      bookingId: bookings[1]._id,
      residentId: residents[1]._id,
      vendorId: vendors[0]._id,
      rating: 4.5,
      comment: 'Diagnosed the shower pressure issue within ten minutes. Very courteous.',
    },
    {
      societyId: society._id,
      bookingId: bookings[2]._id,
      residentId: residents[0]._id,
      vendorId: vendors[1]._id,
      rating: 5,
      comment: 'Clean wiring work and thorough load verification.',
    },
    {
      societyId: society._id,
      bookingId: bookings[3]._id,
      residentId: residents[2]._id,
      vendorId: vendors[2]._id,
      rating: 4.6,
      comment: 'Cooling restored immediately after service.',
    },
    {
      societyId: society._id,
      bookingId: bookings[4]._id,
      residentId: residents[3]._id,
      vendorId: vendors[3]._id,
      rating: 4.7,
      comment: 'Very thorough deep cleaning team; kitchen tiles look brand new.',
    },
  ]);

  // 7. Complaints across blocks, categories & priorities
  await Complaint.insertMany([
    {
      societyId: society._id,
      residentId: residents[2]._id,
      departmentId: deptMap.get('Water & Plumbing Department')!._id,
      title: 'Persistent water seepage in Block B stairwell',
      description: 'Water is leaking down the 2nd-floor service shaft wall in Block B near unit B-102.',
      category: 'Water supply',
      locationBlock: 'Block B',
      unitNumber: 'B-102',
      priority: 'High',
      isEmergencyFlagged: false,
      aiTriage: { suggestedCategory: 'Water supply', suggestedPriority: 'High', suggestedDepartment: 'Water & Plumbing Department', reason: 'Active structural shaft water seepage' },
      status: 'In Progress',
      adminNotes: 'Plumbing supervisor inspecting riser pipe.',
      createdAt: monthsAgo(1),
      updatedAt: monthsAgo(0),
    },
    {
      societyId: society._id,
      residentId: residents[0]._id,
      departmentId: deptMap.get('Electrical Department')!._id,
      title: 'Sparks from Block A basement distribution panel',
      description: 'Visible sparks and burnt odor coming from the basement meter box in Block A.',
      category: 'Electricity',
      locationBlock: 'Block A',
      unitNumber: 'A-101',
      priority: 'Critical',
      isEmergencyFlagged: true,
      aiTriage: { suggestedCategory: 'Electricity', suggestedPriority: 'Critical', suggestedDepartment: 'Electrical Department', reason: 'Potential electrical fire hazard' },
      status: 'Assigned',
      adminNotes: 'Emergency electrician dispatched immediately.',
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
    {
      societyId: society._id,
      residentId: residents[1]._id,
      departmentId: deptMap.get('Water & Plumbing Department')!._id,
      title: 'Low rooftop tank water supply during morning hours',
      description: 'Block B upper floors experience weak water pressure between 7 AM and 9 AM.',
      category: 'Water supply',
      locationBlock: 'Block B',
      unitNumber: 'B-208',
      priority: 'Medium',
      isEmergencyFlagged: false,
      aiTriage: { suggestedCategory: 'Water supply', suggestedPriority: 'Medium', suggestedDepartment: 'Water & Plumbing Department', reason: 'Peak-hour pressure drop' },
      status: 'Under Review',
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
    {
      societyId: society._id,
      residentId: residents[3]._id,
      departmentId: deptMap.get('Sanitation & Waste')!._id,
      title: 'Delayed waste bin clearance behind Block C',
      description: 'Green waste bins near Block C rear exit were not cleared yesterday evening.',
      category: 'Waste management',
      locationBlock: 'Block C',
      unitNumber: 'C-104',
      priority: 'Medium',
      isEmergencyFlagged: false,
      aiTriage: { suggestedCategory: 'Waste management', suggestedPriority: 'Medium', suggestedDepartment: 'Sanitation & Waste', reason: 'Missed waste collection schedule' },
      status: 'Resolved',
      resolvedAt: monthsAgo(0),
      createdAt: monthsAgo(2),
      updatedAt: monthsAgo(1),
    },
    {
      societyId: society._id,
      residentId: residents[2]._id,
      departmentId: deptMap.get('Security & Surveillance')!._id,
      title: 'Visitor barrier arm sensor malfunctioning at North Gate',
      description: 'RFID barrier arm stayed open for 15 minutes during evening peak traffic.',
      category: 'Security',
      locationBlock: 'Block B',
      unitNumber: 'B-102',
      priority: 'High',
      isEmergencyFlagged: false,
      aiTriage: { suggestedCategory: 'Security', suggestedPriority: 'High', suggestedDepartment: 'Security & Surveillance', reason: 'Perimeter access control issue' },
      status: 'Resolved',
      resolvedAt: monthsAgo(1),
      createdAt: monthsAgo(2),
      updatedAt: monthsAgo(1),
    },
    {
      societyId: society._id,
      residentId: residents[0]._id,
      departmentId: deptMap.get('Civil & Roads')!._id,
      title: 'Loose paving tiles near Block A visitor parking',
      description: 'Three concrete pavers have sunk near parking bay 12 creating a tripping hazard.',
      category: 'Road maintenance',
      locationBlock: 'Block A',
      unitNumber: 'A-101',
      priority: 'Low',
      isEmergencyFlagged: false,
      aiTriage: { suggestedCategory: 'Road maintenance', suggestedPriority: 'Low', suggestedDepartment: 'Civil & Roads', reason: 'Localized walkway tile repair' },
      status: 'Submitted',
      createdAt: monthsAgo(0),
      updatedAt: monthsAgo(0),
    },
  ]);

  // 8. Medical Services (Doctors)
  await Doctor.insertMany([
    { societyId: society._id, name: 'Dr. Amna Waheed', specialization: 'General Physician', phone: '+92-321-4440001', email: 'dr.amna@oakridgeclinic.edu', availableTimings: 'Mon–Sat · 09:00 AM – 02:00 PM', clinicLocation: 'Oakridge Medical Center, Block A Ground Floor' },
    { societyId: society._id, name: 'Dr. Salman Haider', specialization: 'Pediatrics', phone: '+92-321-4440002', email: 'dr.salman@oakridgeclinic.edu', availableTimings: 'Mon–Fri · 04:00 PM – 08:30 PM', clinicLocation: 'Oakridge Medical Center, Suite 2' },
    { societyId: society._id, name: 'Dr. Hira Nadeem', specialization: 'Cardiology', phone: '+92-321-4440003', email: 'dr.hira@oakridgeclinic.edu', availableTimings: 'Tue, Thu, Sat · 05:00 PM – 08:00 PM', clinicLocation: 'Community Health Wing, Block B' },
    { societyId: society._id, name: 'Dr. Faisal Javed', specialization: 'Dentistry', phone: '+92-321-4440004', email: 'dr.faisal@oakridgeclinic.edu', availableTimings: 'Mon–Sat · 11:00 AM – 07:00 PM', clinicLocation: 'Oakridge Dental Studio, Plaza 4' },
  ]);

  // 9. Educational Services (Tutors)
  await Tutor.insertMany([
    { societyId: society._id, name: 'Prof. Hamza Iqbal', subjects: ['Mathematics', 'Physics'], qualification: 'M.Phil Physics, LUMS', experienceYears: 8, phone: '+92-333-5550001', email: 'hamza.tutor@smartsociety.edu', availableTimings: 'Mon–Fri · 04:00 PM – 08:00 PM', feePerMonth: 12000 },
    { societyId: society._id, name: 'Ms. Mariam Zafar', subjects: ['English', 'IELTS', 'Creative Writing'], qualification: 'MA English Literature', experienceYears: 6, phone: '+92-333-5550002', email: 'mariam.tutor@smartsociety.edu', availableTimings: 'Mon, Wed, Fri · 03:30 PM – 07:00 PM', feePerMonth: 9500 },
    { societyId: society._id, name: 'Engr. Daniyal Khan', subjects: ['Computer Science', 'Python', 'Web Development'], qualification: 'BSCS, FAST-NUCES', experienceYears: 5, phone: '+92-333-5550003', email: 'daniyal.tutor@smartsociety.edu', availableTimings: 'Tue, Thu, Sat · 05:00 PM – 09:00 PM', feePerMonth: 14000 },
    { societyId: society._id, name: 'Dr. Sadia Anwar', subjects: ['Chemistry', 'Biology'], qualification: 'PhD Biochemistry', experienceYears: 10, phone: '+92-333-5550004', email: 'sadia.tutor@smartsociety.edu', availableTimings: 'Mon–Thu · 04:30 PM – 07:30 PM', feePerMonth: 13000 },
  ]);

  // 10. Gym & Fitness Services
  await GymClass.insertMany([
    { societyId: society._id, gymName: 'Oakridge Apex Fitness Club', facilities: ['Cardio Zone', 'Free Weights', 'Steam Room', 'Locker Showers'], membershipDetails: 'PKR 4,500 / month (Residents) · Family Pass PKR 8,000', timings: 'Daily · 06:00 AM – 11:00 PM', className: 'Strength & Conditioning', trainerName: 'Coach Adeel Butt', trainerContact: '+92-345-6660001' },
    { societyId: society._id, gymName: 'Oakridge Apex Fitness Club', facilities: ['Indoor Studio', 'Mats & Kettlebells', 'Air Conditioned'], membershipDetails: 'Included in Apex Membership or PKR 2,000/mo add-on', timings: 'Mon, Wed, Fri · 07:00 AM – 08:00 AM', className: 'Morning Mobility & Yoga', trainerName: 'Coach Mehwish Tariq', trainerContact: '+92-345-6660002' },
    { societyId: society._id, gymName: 'Block B Ladies Wellness Studio', facilities: ['Pilates Reformers', 'Treadmills', 'Private Changing Area'], membershipDetails: 'PKR 4,000 / month · Ladies Only', timings: 'Mon–Sat · 08:00 AM – 08:00 PM', className: 'Core Pilates & Cardio Burn', trainerName: 'Coach Rabia Sheikh', trainerContact: '+92-345-6660003' },
    { societyId: society._id, gymName: 'Community Court & HIIT Zone', facilities: ['Turf Track', 'Battle Ropes', 'Boxing Bags'], membershipDetails: 'PKR 3,000 / month', timings: 'Tue, Thu, Sat · 06:30 PM – 07:30 PM', className: 'Evening HIIT Bootcamp', trainerName: 'Coach Kamran Ali', trainerContact: '+92-345-6660004' },
  ]);

  console.log('Seeded SmartSociety sample data for Oakridge Residences.');
}
