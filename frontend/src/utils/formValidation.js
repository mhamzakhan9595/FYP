import { EVENT_CATEGORY_IDS, VISUAL_MOOD_IDS } from '../constants/eventIdentity.js';

const ETH_DECIMALS = 6;

export const trimCollapseSpaces = (value = '') => value.replace(/\s+/g, ' ').trim();

export const sanitizeText = (value = '', { maxLength } = {}) => {
  const cleanValue = value.replace(/\u0000/g, '');
  if (!maxLength) return cleanValue;
  return cleanValue.slice(0, maxLength);
};

export const sanitizeIntegerInput = (value = '') => value.replace(/[^\d]/g, '');

export const sanitizeDecimalInput = (value = '', decimals = ETH_DECIMALS) => {
  const clean = value.replace(/[^\d.]/g, '');
  const [whole = '', fraction = ''] = clean.split('.');
  if (clean.split('.').length > 2) return `${whole}.${fraction.slice(0, decimals)}`;
  return fraction.length > 0 ? `${whole}.${fraction.slice(0, decimals)}` : whole + (clean.endsWith('.') ? '.' : '');
};

export const isPositiveInteger = (value) => /^\d+$/.test(String(value)) && Number(value) > 0;

export const isNonNegativeNumber = (value) => value !== '' && !Number.isNaN(Number(value)) && Number(value) >= 0;

export const isValidEthLikePrice = (value, { allowZero = false } = {}) => {
  if (value === '' || value == null) return false;
  if (!/^\d+(\.\d{1,6})?$/.test(String(value))) return false;
  const numeric = Number(value);
  return allowZero ? numeric >= 0 : numeric > 0;
};

export const isFutureDateTime = (dateValue) => {
  if (!dateValue) return false;
  const timestamp = new Date(dateValue).getTime();
  if (Number.isNaN(timestamp)) return false;
  return timestamp > Date.now();
};

export const isValidCoverImageUrl = (url) => {
  const trimmed = trimCollapseSpaces(url || '');
  if (!trimmed) return true;
  if (trimmed.length > 2000) return false;
  if (/^https:\/\//i.test(trimmed)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(trimmed)) return true;
  if (/^\/api\/uploads\/event-covers\/[a-z0-9-]+\.(jpe?g|png|webp|gif)$/i.test(trimmed)) return true;
  return false;
};

export const buildEventFormErrors = (form) => {
  const errors = {};
  const name = trimCollapseSpaces(form.name);
  const description = trimCollapseSpaces(form.description);
  const venue = trimCollapseSpaces(form.venue);

  if (!name) errors.name = 'Event name is required.';
  else if (name.length < 3) errors.name = 'Event name must be at least 3 characters.';
  else if (name.length > 120) errors.name = 'Event name must be 120 characters or fewer.';

  if (!description) errors.description = 'Description is required.';
  else if (description.length < 20) errors.description = 'Description must be at least 20 characters.';
  else if (description.length > 5000) errors.description = 'Description must be 5000 characters or fewer.';

  if (!form.category) errors.category = 'Please choose an event category.';
  else if (!EVENT_CATEGORY_IDS.includes(String(form.category).trim())) {
    errors.category = 'Choose a valid category from the list.';
  }

  const mood = form.visualMood == null ? '' : String(form.visualMood).trim();
  if (mood && !VISUAL_MOOD_IDS.includes(mood)) {
    errors.visualMood = 'Choose a valid visual mood or leave it on Auto.';
  }

  const cover = trimCollapseSpaces(form.coverImageUrl || '');
  if (cover) {
    if (!isValidCoverImageUrl(cover)) {
      errors.coverImageUrl = 'Cover image must be an https:// link, a local upload, or leave blank.';
    }
  }

  if (!venue) errors.venue = 'Venue is required.';
  else if (venue.length < 2) errors.venue = 'Venue must be at least 2 characters.';
  else if (venue.length > 160) errors.venue = 'Venue must be 160 characters or fewer.';

  if (!form.date) errors.date = 'Date and time are required.';
  else if (!isFutureDateTime(form.date)) errors.date = 'Event date must be in the future.';

  if (!isPositiveInteger(form.maxTickets)) errors.maxTickets = 'Max tickets must be greater than 0.';
  if (!isValidEthLikePrice(form.ticketPrice)) errors.ticketPrice = 'Ticket price must be a valid positive value.';
  if (form.maxResalePrice && !isValidEthLikePrice(form.maxResalePrice, { allowZero: true })) {
    errors.maxResalePrice = 'Max resale price must be a valid non-negative value.';
  }
  if (
    form.royaltyPercent === '' ||
    form.royaltyPercent == null ||
    !isNonNegativeNumber(form.royaltyPercent) ||
    Number(form.royaltyPercent) > 100
  ) {
    errors.royaltyPercent = 'Resale royalty must be between 0 and 100%.';
  }
  if (!isPositiveInteger(form.maxResales) || Number(form.maxResales) > 100) {
    errors.maxResales = 'Max resales must be between 1 and 100.';
  }

  return errors;
};

/** Block minting once the scheduled event start time is no longer in the future. */
export const canMintForEventSchedule = (dateValue) => {
  if (dateValue === undefined || dateValue === null || dateValue === '') return false;
  return isFutureDateTime(dateValue);
};

export const buildMintFormErrors = (form, selectedEvent) => {
  const errors = {};
  if (!form.eventId) errors.eventId = 'Please select an event.';
  if (!isPositiveInteger(form.count)) errors.count = 'Ticket quantity must be greater than 0.';
  if (!isPositiveInteger(form.maxResales) || Number(form.maxResales) > 100) {
    errors.maxResales = 'Max resales must be between 1 and 100.';
  }
  if (!isValidEthLikePrice(form.maxResalePrice, { allowZero: true })) {
    errors.maxResalePrice = 'Max resale price must be a valid non-negative value.';
  }

  if (selectedEvent && String(form.eventId) === String(selectedEvent.eventId)) {
    const scheduled = selectedEvent.date;
    const ts = scheduled != null ? new Date(scheduled).getTime() : NaN;
    if (Number.isNaN(ts)) {
      errors.eventId = 'Cannot mint: this event has no valid schedule.';
    } else if (!canMintForEventSchedule(scheduled)) {
      errors.eventId =
        'Cannot mint tickets: this event\'s scheduled time has passed. Choose an upcoming event.';
    }
  }

  if (selectedEvent && isPositiveInteger(form.count)) {
    const maxAllowed = Number(selectedEvent.maxTickets || 0);
    if (maxAllowed > 0 && Number(form.count) > maxAllowed) {
      errors.count = `Mint quantity cannot exceed event max tickets (${maxAllowed}).`;
    }
  }

  return errors;
};
