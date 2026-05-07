import type { Enquiry } from '@/types/types';

export const ENQUIRY_CREATED_EVENT = 'dyeing:enquiry-created';
export const ENQUIRY_BUMP_STORAGE_KEY = 'dyeing_enquiry_bump';

/** Notify admin/sidebar sessions that a new enquiry exists (same tab + other tabs). */
export function emitEnquiryCreated(enquiry: Partial<Enquiry> & { customerName?: string; email?: string }) {
  try {
    window.dispatchEvent(
      new CustomEvent(ENQUIRY_CREATED_EVENT, { detail: { enquiry } })
    );
  } catch {
    /* ignore */
  }
  try {
    localStorage.setItem(ENQUIRY_BUMP_STORAGE_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}
