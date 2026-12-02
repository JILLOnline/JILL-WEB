// Only the presentation fields from the owner-verified intake summary may
// pass through the account gateway and the Customer Account extension.
export function readCustomerRequestDetails(value) {
  if (!Array.isArray(value) || value.length > 32) return [];
  let remaining = 1800;
  const details = [];
  for (const field of value) {
    const {label, value: answer, item} = field ?? {};
    if (typeof label !== 'string' || !label.trim() || label.length > 100 ||
        typeof answer !== 'string' || !answer.trim() || answer.length > 600 ||
        (item !== undefined && (!Number.isInteger(item) || item < 0 || item >= 20))) continue;
    const size = label.length + answer.length;
    if (size > remaining) continue;
    remaining -= size;
    details.push({label, value: answer, ...(item === undefined ? {} : {item})});
  }
  return details;
}
