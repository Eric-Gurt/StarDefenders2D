/* global sdWorld */

import fs from 'fs';

class sdPublicServerStats
{
	constructor( { server_started_at, snapshot_existed } )
	{
		this.server_started_at = server_started_at;
		this.path = sdWorld.server_config_path_const.replace( /server_config(\d*)\.js$/, 'public_server_stats$1.json' );
		this.snapshot_existed = snapshot_existed;
		this.data = null;
		this.snapshot = null;
		this.next_population_sample_at = 0;
		this.next_save_at = 0;
		this.next_snapshot_at = 0;
		this.dirty = false;

		this.Load();
		this.SamplePopulation();
		this.RefreshSnapshot();

		setInterval( () =>
		{
			this.SamplePopulation();
			this.RefreshSnapshot();
			this.SaveIfNeeded();
		}, 1000 );

		process.on( 'SIGTERM', () => this.SaveIfNeeded( true ) );
		process.on( 'SIGINT', () => this.SaveIfNeeded( true ) );
	}
	GetUTCDate()
	{
		return new Date().toISOString().slice( 0, 10 );
	}
	GetConfiguredWorldStartedAt()
	{
		let value = sdWorld.server_config.public_server_stats_world_started_at;
		if ( typeof value !== 'string' )
		return null;

		let time = Date.parse( value );
		if ( !Number.isFinite( time ) )
		return null;

		return time;
	}
	CreateData()
	{
		return {
			schemaVersion: 1,
			worldStartedAt: this.GetConfiguredWorldStartedAt() || ( this.snapshot_existed ? null : Date.now() ),
			day: this.GetUTCDate(),
			daily: {
				playerSampleCount: 0,
				playerSampleTotal: 0,
				peakPlayers: 0,
				playerKills: 0,
				playerDeaths: 0
			}
		};
	}
	Load()
	{
		if ( this.snapshot_existed )
		try
		{
			let loaded = JSON.parse( fs.readFileSync( this.path, 'utf8' ) );
			if ( loaded && loaded.schemaVersion === 1 && typeof loaded.day === 'string' && loaded.daily )
			if ( Number.isFinite( loaded.daily.playerSampleCount ) &&
				 Number.isFinite( loaded.daily.playerSampleTotal ) &&
				 Number.isFinite( loaded.daily.peakPlayers ) &&
				 Number.isFinite( loaded.daily.playerKills ) &&
				 Number.isFinite( loaded.daily.playerDeaths ) )
			{
				this.data = loaded;
			}
		}
		catch ( e )
		{
			if ( e.code !== 'ENOENT' )
			console.warn( 'Unable to load public server stats: ' + e );
		}

		if ( !this.data )
		this.data = this.CreateData();

		let configured_world_started_at = this.GetConfiguredWorldStartedAt();
		if ( configured_world_started_at !== null && this.data.worldStartedAt !== configured_world_started_at )
		{
			this.data.worldStartedAt = configured_world_started_at;
			this.dirty = true;
		}

		this.EnsureCurrentDay();
	}
	EnsureCurrentDay()
	{
		let day = this.GetUTCDate();
		if ( this.data.day !== day )
		{
			this.data.day = day;
			this.data.daily = {
				playerSampleCount: 0,
				playerSampleTotal: 0,
				peakPlayers: 0,
				playerKills: 0,
				playerDeaths: 0
			};
			this.dirty = true;
		}
	}
	GetCurrentPlayers()
	{
		return sdWorld.GetPlayingPlayersCount( false, false );
	}
	SamplePopulation()
	{
		let now = Date.now();
		if ( now < this.next_population_sample_at )
		return;

		this.next_population_sample_at = now + 15000;
		this.EnsureCurrentDay();

		let players = this.GetCurrentPlayers();
		this.data.daily.playerSampleCount++;
		this.data.daily.playerSampleTotal += players;
		this.data.daily.peakPlayers = Math.max( this.data.daily.peakPlayers, players );
		this.dirty = true;
	}
	RecordKill( target, initiator )
	{
		this.EnsureCurrentDay();

		if ( target && target.IsPlayerClass && target.IsPlayerClass() )
		{
			this.data.daily.playerDeaths++;
			this.dirty = true;
		}

		if ( initiator && initiator !== target && initiator.IsPlayerClass && initiator.IsPlayerClass() && initiator._socket )
		{
			this.data.daily.playerKills++;
			this.dirty = true;
		}
	}
	GetLeaderboard()
	{
		let players = [];
		let limit = Math.max( 1, Math.min( 10, ~~sdWorld.server_config.public_server_stats_leaderboard_limit || 10 ) );

		for ( let i = 0; i < sdWorld.sockets.length; i++ )
		{
			let socket = sdWorld.sockets[ i ];
			let character = socket.character;
			if ( !character || !character._list_online || character._is_being_removed )
			continue;

			if ( character.is( sdWorld.entity_classes.sdPlayerSpectator ) )
			continue;

			let name = ( typeof character.title === 'string' ? character.title : '' ).slice( 0, 64 );
			if ( name.length === 0 )
			continue;

			let score = socket.GetScore();
			if ( !Number.isFinite( score ) )
			score = 0;

			players.push({ name: name, score: Math.max( 0, Math.floor( score ) ) });
		}

		players.sort( ( a, b ) => b.score - a.score || a.name.localeCompare( b.name ) );
		players.length = Math.min( players.length, limit );

		for ( let i = 0; i < players.length; i++ )
		players[ i ].rank = i + 1;

		return players;
	}
	GetBiggestBSU()
	{
		let best = null;
		let units = sdWorld.entity_classes.sdBaseShieldingUnit.all_shield_units;
		let types = sdWorld.entity_classes.sdBaseShieldingUnit;
		for ( let i = 0; i < units.length; i++ )
		{
			let unit = units[ i ];
			if ( !unit.enabled || unit._is_being_removed || unit.type === types.TYPE_SCORE_TIMED )
			continue;

			let stored_matter = unit.matter;
			if ( !Number.isFinite( stored_matter ) || stored_matter <= 0 )
			continue;

			if ( !best || stored_matter > best.storedMatter )
			best = {
				storedMatter: Math.floor( stored_matter ),
				type: unit.type === types.TYPE_MATTER ? 'matter' : 'damagePercentage',
				metric: 'storedMatter'
			};
		}
		return best;
	}
	RefreshSnapshot()
	{
		let now = Date.now();
		if ( now < this.next_snapshot_at )
		return;

		this.next_snapshot_at = now + 5000;
		this.EnsureCurrentDay();

		let name = sdWorld.server_config.public_server_stats_name;
		if ( typeof name !== 'string' || name.length === 0 )
		name = null;
		else
		name = name.slice( 0, 80 );

		let world_started_at = Number.isFinite( this.data.worldStartedAt ) ? this.data.worldStartedAt : null;
		let sample_count = this.data.daily.playerSampleCount;
		this.snapshot = {
			schemaVersion: 1,
			server: {
				name: name,
				startedAt: new Date( this.server_started_at ).toISOString(),
				uptimeSeconds: Math.floor( ( now - this.server_started_at ) / 1000 ),
				currentPlayers: this.GetCurrentPlayers(),
				peakPlayersToday: this.data.daily.peakPlayers,
				averagePlayersToday: sample_count > 0 ? this.data.daily.playerSampleTotal / sample_count : null
			},
			leaderboards: {
				onlinePlayers: this.GetLeaderboard()
			},
			world: {
				startedAt: world_started_at === null ? null : new Date( world_started_at ).toISOString(),
				ageSeconds: world_started_at === null ? null : Math.floor( ( now - world_started_at ) / 1000 ),
				biggestBsu: this.GetBiggestBSU(),
				totalKillsToday: this.data.daily.playerKills,
				totalDeathsToday: this.data.daily.playerDeaths
			}
		};
	}
	SaveIfNeeded( force=false )
	{
		if ( !this.dirty )
		return;

		let now = Date.now();
		if ( !force && now < this.next_save_at )
		return;

		this.next_save_at = now + 60000;
		let temporary_path = this.path + '.tmp';
		try
		{
			fs.writeFileSync( temporary_path, JSON.stringify( this.data ) );
			fs.renameSync( temporary_path, this.path );
			this.dirty = false;
		}
		catch ( e )
		{
			console.warn( 'Unable to save public server stats: ' + e );
		}
	}
	GetResponse()
	{
		this.RefreshSnapshot();
		return {
			...this.snapshot,
			generatedAt: new Date().toISOString()
		};
	}
}

export default sdPublicServerStats;
