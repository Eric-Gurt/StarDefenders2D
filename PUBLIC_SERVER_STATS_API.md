# SD2D Public Server Statistics API

## Purpose

SD2D servers can opt in to a small, read-only public JSON endpoint for monitoring services, Discord bots, and status pages.

The endpoint is deliberately designed for public display. It exposes no IP addresses, account hashes/IDs, authentication data, coordinates, inventories, chat, private storage, camera URLs, base ownership, shield boundaries, or game actions.

## Endpoint

```http
GET /api/public/server-stats
```

A monitor should append this fixed path to a server's configured public game URL:

```text
http://<server-host>:<port>/api/public/server-stats
```

Do **not** use `server.host` from the response: it is intentionally absent. The monitor already knows which public URL it requested, and an HTTP `Host` header is client-controlled and therefore unsuitable as an authoritative public address.

### Live test server

This disposable test deployment is currently available at:

```text
http://15.204.253.239:4003/api/public/server-stats
```

It is a test slot, not a production/status-discovery URL. Consumers should use a server owner’s configured URL for real deployments.

## Enabling the endpoint

The feature is **disabled by default**. A server owner enables it in their generated per-server owner configuration file, not in `game/server/sdServerConfig.js`.

For slot `N`, edit `server_configN.js`; for the default slot, edit `server_config.js`:

```js
class sdServerConfigShort
{
    // Existing configuration ...

    static public_server_stats_api = true;
    static public_server_stats_name = 'Example Community Server';
    static public_server_stats_leaderboard_limit = 10; // Valid range: 1–10
    static public_server_stats_world_started_at = '2026-12-01T00:00:00.000Z';
}
```

| Setting | Required | Meaning |
|---|---:|---|
| `public_server_stats_api` | Yes | Must be `true`; otherwise the route returns `404 Not Found`. |
| `public_server_stats_name` | No | Public display name, truncated to 80 characters. Returns `null` when unset. |
| `public_server_stats_leaderboard_limit` | No | Number of leaderboard entries returned. Clamped to 1–10; defaults to 10. |
| `public_server_stats_world_started_at` | Strongly recommended for existing worlds | Immutable UTC ISO-8601 timestamp for the current world/reset. Prevents presenting a false world age after enabling the feature. |

After configuration changes, restart the corresponding SD2D server service.

### World-age behavior

- If `public_server_stats_world_started_at` is a valid timestamp, it is returned as `world.startedAt` and used for `world.ageSeconds`.
- For a new world that has no pre-existing snapshot, the first enabled API startup is used as its world-start time.
- For an existing world without the setting, `world.startedAt` and `world.ageSeconds` return `null`; the API does not guess.

## HTTP behavior

### Enabled

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: public, max-age=5
Access-Control-Allow-Origin: *
```

The five-second HTTP cache recommendation matches the server-side public snapshot refresh cadence.

### Disabled or unavailable

```http
HTTP/1.1 404 Not Found
```

A monitoring API should treat `404` as “not enabled/not available” and omit public statistics rather than retrying aggressively or treating it as a game-server outage.

### Polling recommendation

- Poll **once per minute** under normal operation.
- Use an HTTP timeout of roughly 10 seconds.
- Treat malformed JSON, non-200 responses, or connection failures as unavailable data.
- Do not infer player scores from separate online-count events; use only `leaderboards.onlinePlayers` when it is supplied.
- The endpoint has no authentication and must never receive secrets in query parameters or headers.

## Schema version 1

```ts
type PublicServerStatsV1 = {
  schemaVersion: 1;
  generatedAt: string; // ISO-8601 UTC timestamp generated for this response

  server: {
    name: string | null;
    startedAt: string; // Process/server-start ISO-8601 UTC timestamp
    uptimeSeconds: number;
    currentPlayers: number;
    peakPlayersToday: number;
    averagePlayersToday: number | null;
  };

  leaderboards: {
    onlinePlayers: Array<{
      rank: number;
      name: string;
      score: number;
    }>;
  };

  world: {
    startedAt: string | null;
    ageSeconds: number | null;
    biggestBsu: {
      storedMatter: number;
      type: 'matter' | 'damagePercentage';
      metric: 'storedMatter';
    } | null;
    totalKillsToday: number;
    totalDeathsToday: number;
  };
};
```

Unknown future fields must be ignored. Consumers should tolerate `null`, an empty array, and zero values.

## Complete filled example

The following is an illustrative fully populated **schema version 1** response. It is not live player data:

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-12T20:45:00.123Z",
  "server": {
    "name": "Example Community Server",
    "startedAt": "2026-12-12T17:03:18.470Z",
    "uptimeSeconds": 132101,
    "currentPlayers": 4,
    "peakPlayersToday": 18,
    "averagePlayersToday": 6.42
  },
  "leaderboards": {
    "onlinePlayers": [
      {
        "name": "Nova",
        "score": 12345,
        "rank": 1
      },
      {
        "name": "Rook",
        "score": 9620,
        "rank": 2
      },
      {
        "name": "Iris",
        "score": 4880,
        "rank": 3
      },
      {
        "name": "Byte",
        "score": 1175,
        "rank": 4
      }
    ]
  },
  "world": {
    "startedAt": "2026-12-01T00:00:00.000Z",
    "ageSeconds": 1010700,
    "biggestBsu": {
      "storedMatter": 9001,
      "type": "matter",
      "metric": "storedMatter"
    },
    "totalKillsToday": 76,
    "totalDeathsToday": 98
  }
}
```

## Field definitions and lifecycle

### `generatedAt`

The wall-clock time when this HTTP response was produced. It is not the time the underlying snapshot was first calculated.

### `server.startedAt` and `server.uptimeSeconds`

These describe the current SD2D process:

- `startedAt`: when the current Node server process began.
- `uptimeSeconds`: elapsed time since that process began.

Both reset after a server restart.

### Population fields

`currentPlayers` counts current **visible, alive, non-spectator** players. Hidden/unlisted players are excluded consistently with the existing in-game leaderboard behavior.

`peakPlayersToday` and `averagePlayersToday` are based on the same visible-player count sampled every 15 seconds.

- The daily boundary is **00:00 UTC**.
- `peakPlayersToday` is the largest recorded sample for the active UTC day.
- `averagePlayersToday` is the arithmetic mean of recorded 15-second samples for the active UTC day.
- The counters survive a normal/graceful server restart in a small slot-local data file.
- They are not historical account data and are not backfilled before the API is enabled.

### `leaderboards.onlinePlayers`

This is a live leaderboard of currently connected SD2D characters:

- limited to the configured 1–10 entries;
- sorted by score descending, then name for a deterministic tie break;
- contains rank, public display name, and current score only;
- includes only players whose existing in-game **Appear on leaderboard** preference is enabled;
- excludes spectator characters;
- has no account ID, Discord ID, IP address, socket ID, token, location, inventory, session time, or lifetime score.

Scores are live character scores. SD2D does not have an authoritative persistent all-time or weekly score leaderboard, so this API deliberately does not fabricate one.

### `world.startedAt` and `world.ageSeconds`

These refer to the current world/reset lifecycle, not process uptime. See the configuration section for how an owner defines an existing world’s start time.

### `world.biggestBsu`

This is deliberately anonymous and location-free.

It means the currently enabled eligible BSU with the largest current `matter` value:

- Blue/matter BSUs and damage-percentage BSUs are eligible.
- Green/crystal BSUs are excluded because their resource is crystal reserve, not matter.
- Red score-timed BSUs are excluded because their resource is score time, not matter.
- Disabled and removed BSUs are excluded.
- `storedMatter` is the selected BSU’s current stored `matter`, rounded down to an integer.
- `type` is either `matter` or `damagePercentage`.
- `metric` is fixed to `storedMatter` in schema version 1.

No owner name, player/account identifier, coordinates, protected-block count, footprint, shield boundary, or base location is returned.

### `world.totalKillsToday` and `world.totalDeathsToday`

These are UTC-daily aggregate **player-versus-player** activity totals:

- `totalKillsToday`: a player character killed another player character.
- `totalDeathsToday`: a player character died, regardless of cause.
- They begin counting when the feature is enabled; they are not historical/backfilled values.
- They reset at 00:00 UTC.
- They survive normal/graceful restarts in the same slot-local aggregation file.
- They are global aggregates only—there is no K/D leaderboard or player-specific combat data.

Mob kills, economy/credits, missions, damage totals, unique-player totals, session duration, lifetime score, all-time score, and weekly score are intentionally not exposed in schema version 1 because upstream SD2D does not maintain them as reliable, privacy-safe durable metrics.

## Local aggregate file

When enabled, the server maintains a small file alongside its slot configuration:

```text
public_server_stats.json       # default slot
public_server_stats1003.json   # slot 1003
```

It is an implementation detail and must not be exposed through web/static file serving. SD2D writes it atomically at most once per minute and on graceful `SIGTERM`/`SIGINT` shutdown. A hard crash can lose updates since the last successful write.

A world reset should remove the corresponding `public_server_stats<N>.json` file or set a new `public_server_stats_world_started_at` timestamp before restarting, so the reset begins with a clean lifecycle record.

## Example monitor integration logic

```js
async function fetchSd2dPublicStats(serverUrl) {
  const endpoint = new URL('/api/public/server-stats', serverUrl);

  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000)
  });

  if (response.status === 404) {
    return null; // Stats API is not enabled for this server.
  }

  if (!response.ok) {
    throw new Error(`SD2D stats request failed: HTTP ${response.status}`);
  }

  const stats = await response.json();
  if (stats.schemaVersion !== 1) {
    throw new Error(`Unsupported SD2D stats schema: ${stats.schemaVersion}`);
  }

  return stats;
}
```

For a Discord embed, a sensible compact rendering is:

- server name;
- `currentPlayers`, daily peak, and daily average;
- world age when non-null;
- biggest BSU stored matter when non-null;
- the top 5–10 `onlinePlayers` as `#rank name — score`;
- daily kills/deaths as optional aggregate activity text.

Never display or infer data that the endpoint does not explicitly provide.
