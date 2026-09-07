import { finding } from '../results/finding.js';

export function registerRepositoryRootCapability(registry) {
  return registry.register({
    id: 'repository-root-recognition',
    address: ['skill', 'repository-root', 'recognition'],
    operators: ['OBSERVE', 'ASSESS', 'DECIDE', 'VERIFY'],
    isApplicable: () => true,
    execute: ({ capability, repository }) => [finding({
      capability,
      status: repository.status,
      diagnosticId: repository.status === 'PASS' ? 'START_REPOSITORY_ROOT_RECOGNIZED' : 'START_REPOSITORY_ROOT_NOT_FOUND',
      applicability: 'APPLICABLE',
      evidence: repository,
      verification: 'The target ancestry must contain a readable .git directory or gitdir file.',
    })],
  });
}
