import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useSession} from '../../shared/session/session-store';
import {listFavorites, removeFavorite, saveFavorite, type FavoriteTarget} from './discovery-api';

export function useFavorites() {
  const user = useSession(state => state.user);
  const canSave = Boolean(user?.roles.includes('BUYER') && user.emailVerifiedAt && user.status === 'ACTIVE');
  const queryKey = ['favorites', user?.id];
  const client = useQueryClient();
  const result = useQuery({
    queryKey,
    enabled: canSave,
    queryFn: ({signal}) => listFavorites(signal),
  });
  const mutation = useMutation({
    mutationFn: async ({target, favoriteId}: {target: FavoriteTarget; favoriteId?: string}) => {
      if (favoriteId) await removeFavorite(favoriteId);
      else await saveFavorite(target);
    },
    onSuccess: async () => {
      if (useSession.getState().user?.id === user?.id) await client.invalidateQueries({queryKey});
    },
  });
  return {canSave, result, mutation};
}
