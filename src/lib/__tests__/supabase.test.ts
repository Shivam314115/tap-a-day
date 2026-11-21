import { supabase } from '../supabase';

describe('Supabase Client Wiring', () => {
  it('initializes and can call auth.getSession()', async () => {
    const { data, error } = await supabase.auth.getSession();
    expect(error).toBeNull();
    expect(data.session).toBeNull();
  });
});
