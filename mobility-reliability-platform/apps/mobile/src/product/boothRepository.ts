import { DemoProductRepository } from './repository';

/** Web-only role links. These never grant a role in the native Firebase runtime. */
export function createBoothRepository(search: string) {
  const repository = new DemoProductRepository();
  if (new URLSearchParams(search).get('role') === 'repairer') {
    // The in-memory adapter changes its snapshot synchronously before resolving.
    void repository.setRole('repairer');
  }
  return repository;
}
