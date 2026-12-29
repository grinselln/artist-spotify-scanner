export async function fetchSpotifyUserName(accessToken: string): Promise<string | null> {
  const cached = localStorage.getItem('spotify_user_name');
  if (cached) return cached;

  const res = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;

  const profile = await res.json();
  const name = profile.display_name || profile.id || null;
  if (name) localStorage.setItem('spotify_user_name', name);
  return name;
}
