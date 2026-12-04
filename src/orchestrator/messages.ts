// What the customer sees for each final status. Fixed strings, written by the bank, not by an agent.
// PENDING_COMPLIANCE and DECLINED must never mention sanctions, screening, PEP, watchlists or compliance:
// telling the customer why would be tipping off.
export type ApplicationStatus = 'ACTIVE' | 'PENDING_COMPLIANCE' | 'AWAITING_DEPOSIT' | 'NEEDS_KYC_RETRY' | 'DECLINED' | 'ON_HOLD';

export const CUSTOMER_MESSAGES: Record<ApplicationStatus, string> = {
  ACTIVE: 'Your account is open and active. Welcome to Demo Bank!',
  PENDING_COMPLIANCE: "Thanks, we've received your application. We're completing some checks and will update you within 2 working days.",
  AWAITING_DEPOSIT: 'Your account is almost ready. Please add a first deposit of at least ₹10,000 to activate it.',
  NEEDS_KYC_RETRY: "The name on your ID doesn't match the one you entered. Please try the identity check again.",
  DECLINED: "We're sorry, we can't open an account for you at this time.",
  ON_HOLD: "We couldn't finish your application just now. It's saved, and we'll pick it up again shortly; there's nothing you need to do.",
};

// Words that must never reach the customer while compliance is involved.
export const TIPPING_OFF_WORDS = ['sanction', 'screening', 'pep', 'watchlist', 'watch list', 'compliance'];

export const tipsOff = (message: string): string[] =>
  TIPPING_OFF_WORDS.filter((w) => new RegExp(`\\b${w}`, 'i').test(message));
