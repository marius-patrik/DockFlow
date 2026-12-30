export function bodiesCatalogue() {
  return {
    section: '§4 bodies and components in modelling',
    operations: [
      'list',
      'add',
      'rename',
      'assignMaterial',
      'setVisible',
      'remove',
      'componentFromBody',
      'componentToBody',
      'activate',
      'appendFeature',
      'ground',
      'rigidGroupCreate',
      'rigidGroupDelete',
      'rigidGroupMove',
      'setOrigin',
      'originPlanes',
      'properties',
      'validate',
    ],
    bodyIdentity: 'metadata order per component maps to kernel solids in compound order',
  };
}
