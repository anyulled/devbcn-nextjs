export function reviewActionFailure(action: string, error: string): string {
  if (/relation ".+" does not exist/i.test(error)) {
    return `${action} failed because the planner could not verify access. Ask a DevBcn administrator to check the database setup, then retry.`;
  }
  return `${action} failed. ${error}`;
}
