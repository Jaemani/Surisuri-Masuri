export class RuntimeDeadlineError extends Error {
  constructor() { super('runtime_deadline_exceeded'); }
}
/** Late SDK results are ignored by the caller's session/generation fence. */
export async function withRuntimeDeadline<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new RuntimeDeadlineError()), milliseconds);
    })]);
  } finally { clearTimeout(timer); }
}
