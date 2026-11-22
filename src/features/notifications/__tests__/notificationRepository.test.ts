import {
  getNotificationPrefs,
  updatePreferredTime,
} from '../notificationRepository';
import { supabase } from '@/src/lib/supabase';

describe('Notification Repository (T3.4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('retrieves notification preferences for a user', async () => {
    const mockSelect = jest.fn().mockReturnThis();
    const mockEq = jest.fn().mockReturnThis();
    const mockMaybeSingle = jest.fn().mockResolvedValue({
      data: {
        user_id: 'user-123',
        daily_prompt: true,
        preferred_time: '20:00:00',
      },
      error: null,
    });

    jest.spyOn(supabase, 'from').mockReturnValue({
      select: mockSelect,
      eq: mockEq,
      maybeSingle: mockMaybeSingle,
    } as any);

    const { data, error } = await getNotificationPrefs('user-123');
    expect(error).toBeNull();
    expect(data?.preferred_time).toBe('20:00:00');
    expect(data?.daily_prompt).toBe(true);
  });

  it('updates preferred time and daily prompt flag', async () => {
    const mockUpsert = jest.fn().mockResolvedValue({ error: null });

    jest.spyOn(supabase, 'from').mockReturnValue({
      upsert: mockUpsert,
    } as any);

    const res = await updatePreferredTime('user-123', '09:00:00', true);
    expect(res.success).toBe(true);
    expect(res.error).toBeNull();
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-123',
        preferred_time: '09:00:00',
        daily_prompt: true,
      }),
    );
  });
});
