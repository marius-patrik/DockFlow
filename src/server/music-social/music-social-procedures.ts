import { musicSocialProfileProcedures } from './profile-procedures';
import { musicSocialShareInteractionProcedures } from './share-interaction-procedures';
import { musicSocialShareProcedures } from './share-procedures';

export const musicSocialProcedures = {
  ...musicSocialProfileProcedures,
  ...musicSocialShareProcedures,
  ...musicSocialShareInteractionProcedures,
};
