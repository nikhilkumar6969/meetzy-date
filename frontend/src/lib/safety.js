const PRIVATE_PLACE_PATTERNS = [
  /\b(my|your|own|private)\s+(home|house|flat|apartment|room|place|bedroom|villa|pg|hostel)\b/i,
  /\b(flat|apartment|bhk|bungalow|pg|hostel|dorm|oyo|hotel\s*room|guest\s*house|air\s*bnb|airbnb|residence|quarter)\b/i,
  /\b(room\s*no\.?|flat\s*no\.?|house\s*no\.?|door\s*no\.?|floor\s*\d+)\b/i,
];

const SOLICITATION_PATTERNS = [
  /\b(sex|sexual|nude|nudes|kiss|make\s*out|cuddle|hookup|hook\s*up|escort|happy\s*ending|intimate|romantic|date\s*me|girlfriend|boyfriend|bed|oyo|hotel\s*room|massage)\b/i,
];

const CONTACT_PATTERNS = [
  /(\+?91[\s-]?)?[6-9]\d{9}\b/g,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
  /\b(whatsapp|telegram|insta|instagram|snapchat|snap|signal)\s*[:@-]?\s*[a-zA-Z0-9._]+/gi,
];

export function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function validatePublicPlace(place) {
  const trimmed = (place || '').trim();
  if (trimmed.length < 5) {
    return { valid: false, reason: 'Enter a specific public venue in Jagdalpur (e.g., "Dalpat Sagar Promenade, Jagdalpur").' };
  }
  for (const rx of PRIVATE_PLACE_PATTERNS) {
    if (rx.test(trimmed)) {
      return {
        valid: false,
        reason: 'Private residences, flats, PGs, and hotel rooms are blocked for safety. Choose a public café, mall, park, cinema, or wedding venue.',
      };
    }
  }
  return { valid: true, reason: '' };
}

export function checkChatMessageSafety(text, isBookingConfirmed) {
  const value = (text || '').trim();
  if (!value) return { ok: false, flagged: false, reason: 'Message cannot be empty.' };

  for (const rx of SOLICITATION_PATTERNS) {
    if (rx.test(value)) {
      return {
        ok: false,
        flagged: true,
        reason: 'This message violates our platonic-only code of conduct (sexual or romantic solicitation). Repeat offenses trigger automatic account suspension.',
      };
    }
  }

  if (!isBookingConfirmed) {
    for (const rx of CONTACT_PATTERNS) {
      rx.lastIndex = 0;
      if (rx.test(value)) {
        return {
          ok: false,
          flagged: false,
          contactBlocked: true,
          reason: 'Phone numbers, emails, and social handles are hidden until a booking is confirmed and paid in escrow.',
        };
      }
    }
  }

  return { ok: true, flagged: false };
}

export function calculatePriceBreakdown(hourlyRate, hours) {
  const total = Math.round(Number(hourlyRate || 0) * Number(hours || 1));
  const platformFee = Math.round(total * 0.15);
  const companionPayout = total - platformFee;
  return { total, platformFee, companionPayout };
}
