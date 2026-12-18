/**
 * The input rules from ddd.md, written once.
 *
 * Every function takes a request body and returns an object of broken fields:
 *   {}                                   -> valid
 *   { title: 'title is required' }       -> invalid
 *
 * The API uses them through the `validate()` middleware (400 JSON),
 * the page controllers through the models (the form is re-rendered with the errors).
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUSES = ['applied', 'interview', 'offer', 'rejected'];
const ROLES = ['graduate', 'admin'];

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
const isText = (v) => typeof v === 'string' || typeof v === 'number';
const isBoolLike = (v) => [true, false, 'true', 'false', 'on', 'off', '1', '0', 1, 0].includes(v);

const thisYear = () => new Date().getFullYear();

function text(errors, data, field, { required = false, max, label = field, strict = false } = {}) {
  const value = data[field];
  if (value === undefined || value === null || value === '') {
    if (required) errors[field] = `${label} is required`;
    return;
  }
  if (strict ? typeof value !== 'string' : !isText(value)) {
    errors[field] = `${label} must be text`;
    return;
  }
  const trimmed = String(value).trim();
  if (required && !trimmed) errors[field] = `${label} is required`;
  else if (max && trimmed.length > max) errors[field] = `${label} must be ${max} characters or fewer`;
}

function pickAlias(data, camel, snake) {
  return data[camel] !== undefined ? data[camel] : data[snake];
}

/* ---------- users ---------- */

function password(errors, value, field = 'password') {
  if (isBlank(value)) errors[field] = 'password is required';
  else if (typeof value !== 'string') errors[field] = 'password must be text';
  else if (value.length < 8) errors[field] = 'password must be at least 8 characters';
  else if (value.length > 72) errors[field] = 'password must be 72 characters or fewer';
}

/**
 * @param {object} data      the body
 * @param {object} options   partial: PATCH (only the fields sent are checked)
 *                           withPassword: sign-up (a password is required)
 */
function user(data = {}, { partial = false, withPassword = false } = {}) {
  const errors = {};
  const needs = (field) => !partial || data[field] !== undefined;

  if (needs('name')) text(errors, data, 'name', { required: true, max: 120, strict: true });

  if (needs('email')) {
    if (isBlank(data.email)) errors.email = 'email is required';
    else if (typeof data.email !== 'string' || !EMAIL.test(data.email.trim())) errors.email = 'email must be a valid e-mail address';
    else if (data.email.trim().length > 160) errors.email = 'email must be 160 characters or fewer';
  }

  if (withPassword) password(errors, data.password);

  text(errors, data, 'department', { max: 120 });

  const isAlumni = pickAlias(data, 'isAlumni', 'is_alumni');
  if (isAlumni !== undefined && !isBoolLike(isAlumni)) errors.isAlumni = 'isAlumni must be true or false';

  const year = pickAlias(data, 'graduationYear', 'graduation_year');
  if (!isBlank(year)) {
    const n = Number(year);
    if (!Number.isInteger(n) || n < 1950 || n > thisYear() + 6) {
      errors.graduationYear = `graduationYear must be a year between 1950 and ${thisYear() + 6}`;
    }
  }

  return errors;
}

/* ---------- job postings (ddd.md §3.2) ---------- */

function jobPosting(data = {}, { partial = false } = {}) {
  const errors = {};
  const needs = (field) => !partial || data[field] !== undefined;

  if (needs('title')) text(errors, data, 'title', { required: true, max: 120, strict: true });
  if (needs('company')) text(errors, data, 'company', { required: true, max: 160, strict: true });
  text(errors, data, 'location', { max: 120, label: 'city', strict: true });
  text(errors, data, 'description', { max: 5000, strict: true });

  const open = pickAlias(data, 'isOpen', 'is_open');
  if (open !== undefined && !isBoolLike(open)) errors.isOpen = 'isOpen must be true or false';
  return errors;
}

/* ---------- applications ---------- */

function applicationStatus(data = {}) {
  const errors = {};
  if (isBlank(data.status)) errors.status = 'status is required';
  else if (!STATUSES.includes(data.status)) errors.status = `status must be one of: ${STATUSES.join(', ')}`;
  return errors;
}

/* ---------- announcements ---------- */

function announcement(data = {}, { partial = false } = {}) {
  const errors = {};
  const needs = (field) => !partial || data[field] !== undefined;
  if (needs('title')) text(errors, data, 'title', { required: true, max: 160, strict: true });
  if (needs('body')) text(errors, data, 'body', { required: true, max: 5000, strict: true });
  return errors;
}

/* ---------- auth ---------- */

function login(data = {}) {
  const errors = {};
  if (isBlank(data.email)) errors.email = 'email is required';
  else if (typeof data.email !== 'string') errors.email = 'email must be text';
  if (isBlank(data.password)) errors.password = 'password is required';
  else if (typeof data.password !== 'string') errors.password = 'password must be text';
  return errors;
}

function emailOnly(data = {}) {
  const errors = {};
  if (isBlank(data.email)) errors.email = 'email is required';
  else if (typeof data.email !== 'string' || !EMAIL.test(data.email.trim())) errors.email = 'email must be a valid e-mail address';
  return errors;
}

function newPassword(data = {}) {
  const errors = {};
  password(errors, data.password);
  if (!errors.password && data.passwordConfirm !== undefined && data.passwordConfirm !== data.password) {
    errors.passwordConfirm = 'the two passwords do not match';
  }
  return errors;
}

module.exports = {
  user,
  jobPosting,
  applicationStatus,
  announcement,
  login,
  emailOnly,
  newPassword,
  STATUSES,
  ROLES,
};
