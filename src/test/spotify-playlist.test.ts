#!/usr/bin/env bun

// Test script for Spotify playlist playback
// Usage: bun run src/test/spotify-playlist.test.ts

import { stdin, stdout } from 'node:process';
import * as readline from 'node:readline/promises';

interface SpotifyPlayRequest {
  context_uri: string;
  offset?: { position: number };
  position_ms?: number;
}

async function question(prompt: string): Promise<string> {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(prompt);
  rl.close();
  return answer.trim();
}

async function playSpotifyPlaylist(accessToken: string, playlistUri: string, position = 0, positionMs = 0) {
  const body: SpotifyPlayRequest = {
    context_uri: playlistUri,
    offset: { position },
    position_ms: positionMs
  };

  const res = await fetch('https://api.spotify.com/v1/me/player/play', {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    let errText: string;
    try {
      const errJson = await res.json();
      errText = JSON.stringify(errJson);
    } catch {
      errText = await res.text();
    }
    throw new Error(`Spotify API error: ${res.status} ${errText}`);
  }

  console.log('✅ Playback started');
  return true;
}

async function main() {
  console.log('🎵 Spotify Playlist Playback Test');
  console.log('─'.repeat(40));

  // Get access token from env or prompt
  let accessToken = process.env.SPOTIFY_ACCESS_TOKEN;
  if (!accessToken) {
    accessToken = await question('Enter your Spotify access token: ');
  }

  if (!accessToken) {
    console.error('❌ No access token provided');
    process.exit(1);
  }

  // Get playlist URI from env or prompt
  let playlistUri = process.env.SPOTIFY_PLAYLIST_URI;
  if (!playlistUri) {
    playlistUri = await question('Enter Spotify playlist URI (e.g., spotify:playlist:37i9dQZF1DXcBWIGoYBM5M): ');
  }

  if (!playlistUri || !playlistUri.startsWith('spotify:playlist:')) {
    console.error('❌ Invalid playlist URI. Must start with "spotify:playlist:"');
    process.exit(1);
  }

  // Optional position
  let position = 0;
  const posInput = process.env.SPOTIFY_POSITION;
  if (posInput) {
    position = parseInt(posInput, 10);
  } else {
    const input = await question('Enter starting track position (default 0): ');
    if (input) position = parseInt(input, 10) || 0;
  }

  console.log(`\n📋 Playlist: ${playlistUri}`);
  console.log(`🎯 Position: ${position}`);
  console.log('🚀 Starting playback...\n');

  try {
    await playSpotifyPlaylist(accessToken, playlistUri, position);
    console.log('\n✨ Done!');
  } catch (err) {
    console.error('\n❌ Failed:', err.message);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  main();
}