import sdShop from '../client/sdShop.js';
import sdWorld from '../sdWorld.js';
import sdSound from '../sdSound.js';
import sdEntity from './sdEntity.js';
import sdEffect from './sdEffect.js';
import sdCharacter from './sdCharacter.js';
import sdCom from './sdCom.js';
import sdCrystal from './sdCrystal.js';
import sdBlock from './sdBlock.js';
import sdGun from './sdGun.js';
import sdTask from './sdTask.js';
import sdFactions from './sdFactions.js';
import sdDrone from './sdDrone.js';
import sdJunk from './sdJunk.js';
import sdCouncilIncinerator from './sdCouncilIncinerator.js';
import sdCouncilMachine from './sdCouncilMachine.js';
import sdCouncilNullifier from './sdCouncilNullifier.js';
import sdWeather from './sdWeather.js';


import sdRenderer from '../client/sdRenderer.js';


class sdBeamProjector extends sdEntity
{
	static init_class()
	{
		sdBeamProjector.img_bp = sdWorld.CreateImageFromFile( 'sdBeamProjector2' );
		sdBeamProjector.img_large_bp = sdWorld.CreateImageFromFile( 'sdBeamProjector3' );

		/*
		sdBeamProjector.img_bp = sdWorld.CreateImageFromFile( 'beam_projector' );
		sdBeamProjector.img_bp_working = sdWorld.CreateImageFromFile( 'beam_projector_working' );
		sdBeamProjector.img_bp_blocked = sdWorld.CreateImageFromFile( 'beam_projector_blocked' );
		*/
		sdBeamProjector.img_crystal = sdWorld.CreateImageFromFile( 'merger_core' );
		
		sdBeamProjector.projector_counter = 0;
		
		sdBeamProjector.big_projector_counter = 0;
		
		sdBeamProjector.TYPE_PROJECTOR = 0; // Main projector
		sdBeamProjector.TYPE_PYLON = 1; // Pylons, can attach to main projector for task speed boost
		sdBeamProjector.TYPE_LARGE_PROJECTOR = 2; // Large beam projector
		
		sdWorld.entity_classes[ this.name ] = this; // Register for object spawn
	}
	get hitbox_x1() { return this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? -108 : this.type === sdBeamProjector.TYPE_PROJECTOR ? -29 : -7; }
	get hitbox_x2() { return this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 108 : this.type === sdBeamProjector.TYPE_PROJECTOR ? 29 : 7; }
	get hitbox_y1() { return this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 0 : this.type === sdBeamProjector.TYPE_PROJECTOR ? 0 : -8; }
	get hitbox_y2() { return this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 31.5 : this.type === sdBeamProjector.TYPE_PROJECTOR ? 31.5 : 17; }
	
	get hard_collision()
	{ return true; }
	
	get is_static() // Static world objects like walls, creation and destruction events are handled manually. Do this._update_version++ to update these
	{ return false; }
	
	Damage( dmg, initiator=null )
	{
		if ( !sdWorld.is_server )
		return;
	
		if ( this.progress > 100 )
		return;
	
		dmg = Math.abs( dmg );

		if ( this.hea > 0 )
		{
			this.hea -= dmg;
			
			//this._update_version++;

			if ( this.hea <= 0 )
			{
				this.SpawnUnstableCores()
				this.remove();
			}
			/*else
			{
				this._regen_timeout = 30 * 10;
			}*/
		}
	}
	constructor( params )
	{
		super( params );

		this.sx = 0;
		this.sy = 0;
		
		this.type = params.type || sdBeamProjector.TYPE_PROJECTOR;
		
		this.hmax = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 162000 : this.type === sdBeamProjector.TYPE_PROJECTOR ? 18000 : 3000;
		// A lot of things are going on with the large beam projector compared to regular.
		this.hea = this.hmax;
		this._regen_timeout = 30;
		//this.has_anticrystal = false;
		this._spawn_event_timer = 150;
		this._spawn_pylon_timer = 30 * 60 + ( 30 * Math.random() * 30 ); // 60-90 seconds for pylon to spawn
		
		this._last_event_entities = []; // Net ID's of Council structures that were spawned by the beam projector
		this._added_difficulty = 0; // Add some difficulty to projector after destroying event entity?
		
		this._spawn_drones_timer = -1;
		this._drone_count = 0; // How much drones left to spawn?
		this._drones_to_spawn = 0; // Drones spawn in waves now.
		this._notify_players_in = 30; // Notify players about the task
		
		this.enabled = true; // Something will be able to disable it? Quite probably.
		
		this._ai_team = 0;
		
		this.progress = 0; // Task progress - needed for "Protect" task types
		
		this.pylons = 0; // 1 = left pylon, 2 = right pylon, 3 = both pylons attached.
		
		this._nullifiers_to_spawn = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 6 : 3;
		
		this._bombs_to_spawn = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 8 : 4;
		
		this._pylons_to_spawn = 2;
		
		this._spawned_ai = false; // Spawn SD AI
		this._friendly_ai_left = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 3 : 1;
		
		//this.matter_max = 5500;
		//this.matter = 100;
		
		this._spawned_cores = false; // Just in case
		
		this._ai_told_player = false; // Intro message from SD soldier to a player
		
		this._armor_protection_level = 0;
		
		if ( this.type === sdBeamProjector.TYPE__PROJECTOR )
		sdBeamProjector.projector_counter++; // Small projector
		
		if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
		sdBeamProjector.big_projector_counter++;
		//this._regen_mult = 1;
	}

	IsEarlyThreat() // Used during entity build & placement logic - basically turrets, barrels, bombs should have IsEarlyThreat as true or else players would be able to spawn turrets through closed doors & walls. Coms considered as threat as well because their spawn can cause damage to other players
	{ return true; }
	
	/*GetIgnoredEntityClasses() // Null or array, will be used during motion if one is done by CanMoveWithoutOverlap or ApplyVelocityAndCollisions
	{
		return [ 'sdGun', 'sdBullet', 'sdCharacter' ];
	}*/

	/*onBuilt()
	{
		sdSound.PlaySound({ name:'command_centre', x:this.x, y:this.y, volume:1 });
	}*/
	SpawnUnstableCores()
	{
		// Rewards partial progression of the beam projector task, but obviously completing it is more rewarding.
		if ( this._spawned_cores )
		return;
	
		this._spawned_cores = true;
		let progress_mult = this.progress >= 100 ? 1 : Math.min( 0.65, this.progress ); // Core power scales with task progress, max 65% if failed
		// Large beam projectors also have core count depending on progress too.
		
		{
			// Only if progress is over 50% for small beam projector.
			if ( this.type === sdBeamProjector.TYPE_PROJECTOR && this.progress >= 50 )
			{
				let pylon_mult = 1 + ( this.pylons === 3 ? 0.3 : this.pylons > 0 ? 0.15 : 0 ); // Pylons give up to 30% stronger unstable cores
				
				let x = this.x;
				let y = this.y;
				//let sx = this.sx;
				//let sy = this.sy;
								
				//if ( this.progress >= 50 )
				{
					sdWorld.SendEffect({ 
						x:this.x, 
						y:this.y, 
						radius:90, // 80 was too much?
						damage_scale: 0.01, // 5 was too deadly on relatively far range
						type:sdEffect.TYPE_EXPLOSION_NON_ADDITIVE, 
						owner:this,
						color:'#000000',
						no_smoke: true,
						shrapnel: true
					});
					
					setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...
						
						let gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_UNSTABLE_CORE });

						//gun.sx = sx;
						//gun.sy = sy;
						sdEntity.AddEntityToEntitiesArray( gun );

						gun._max_dps = Math.min( gun._max_dps * pylon_mult * progress_mult, 450 ); // Increase core power
					}, 500 );
				}

				if ( this.progress >= 100 )
				{
					let score;
					score = new sdGun({ x:x, y:y, class:sdGun.CLASS_BUILDTOOL_UPG });
					score.extra = 1;
					sdEntity.AddEntityToEntitiesArray( score );
				}
				
			}
			if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ) // Large projector spawns 3 unstable cores, which are 10% stronger than regular ones on average.
			{
				let mult = 1.3;
								
				let x = this.x;
				let y = this.y;
				//let sx = this.sx;
				//let sy = this.sy;
				if ( this.progress >= 25 )
				{
					sdWorld.SendEffect({ 
						x:this.x, 
						y:this.y, 
						radius:90, // 80 was too much?
						damage_scale: 0.01, // 5 was too deadly on relatively far range
						type:sdEffect.TYPE_EXPLOSION_NON_ADDITIVE, 
						owner:this,
						color:'#000000',
						no_smoke: true,
						shrapnel: true
					});
					
					setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...
						
						let gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_UNSTABLE_CORE });

						//gun.sx = sx;
						//gun.sy = sy;
						sdEntity.AddEntityToEntitiesArray( gun );

						gun._max_dps = Math.min( gun._max_dps * mult * progress_mult, 450 ); // Increase core power
					}, 500 );
				}

				if ( this.progress >= 50 )
				{
					sdWorld.SendEffect({ 
						x:this.x - 32, 
						y:this.y, 
						radius:90, // 80 was too much?
						damage_scale: 0.01, // 5 was too deadly on relatively far range
						type:sdEffect.TYPE_EXPLOSION_NON_ADDITIVE, 
						owner:this,
						color:'#000000',
						no_smoke: true,
						shrapnel: true
					});
					
					setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...
						
						let gun = new sdGun({ x:x - 32, y:y, class:sdGun.CLASS_UNSTABLE_CORE });

						//gun.sx = sx;
						//gun.sy = sy;
						sdEntity.AddEntityToEntitiesArray( gun );

						gun._max_dps = Math.min( gun._max_dps * mult * progress_mult, 450 ); // Increase core power
					}, 500 );
				}
				if ( this.progress >= 75 )
				{
					sdWorld.SendEffect({ 
						x:this.x + 32, 
						y:this.y, 
						radius:90, // 80 was too much?
						damage_scale: 0.01, // 5 was too deadly on relatively far range
						type:sdEffect.TYPE_EXPLOSION_NON_ADDITIVE, 
						owner:this,
						color:'#000000',
						no_smoke: true,
						shrapnel: true
					});
					setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...
						
						let gun = new sdGun({ x:x + 32, y:y, class:sdGun.CLASS_UNSTABLE_CORE });

						//gun.sx = sx;
						//gun.sy = sy;
						sdEntity.AddEntityToEntitiesArray( gun );

						gun._max_dps = Math.min( gun._max_dps * mult * progress_mult, 450 ); // Increase core power
					}, 500 );
				}

				if ( this.progress >= 100 )
				{
					let score;
					score = new sdGun({ x:x, y:y, class:sdGun.CLASS_BUILDTOOL_UPG });
					score.extra = 2;
					sdEntity.AddEntityToEntitiesArray( score );
				}
			}
		}
	}
	IsTeleportable()
	{
		return this.type !== sdBeamProjector.TYPE_LARGE_PROJECTOR;
	}

	get mass() { return this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 3000 : this.type === sdBeamProjector.TYPE_PROJECTOR ? 300 : 65; } // Recommended to move with vehicles if blocked by something
	/*MeasureMatterCost()
	{
		//return 0; // Hack
		
		return 2000;
	}
	*/
	HookAttempt() // true for allow. this._current_target is sdBullet that is hook tracer
	{
		if ( !sdWorld.is_server )
		return false;
				
		if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
		return false;
	
		return true;
	}
	HasPlayersNearby()
	{
		for ( let i = 0; i < sdWorld.sockets.length; i++ )
		{
			let character = sdWorld.sockets[ i ].character;
			if ( character )
			if ( sdWorld.Dist2D( character.x, character.y, this.x, this.y ) < 600 )
			return true;
		}
		return false;
	}
	TeleportDistantEntity( ent )
	{
		// Event spawned entities go too astray, it teleports them back on top of the objective
		if ( !ent || ent._is_being_removed )
		return;
	
		let x,y;
		let tr = 100;
		do
		{
			x = this.x + 1000 + ( 200 - ( tr * 2 ) ) - ( Math.random() * ( 2400 - ( tr * 4 ) ) ); // Potential spawn radius scales over attempts

			if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
			x = sdWorld.world_bounds.x1 + 64 + ( Math.random() * 192 );

			if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
			x = sdWorld.world_bounds.x2 - 64 - ( Math.random() * 192 );

			y = this.y + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) );
			if ( y < sdWorld.world_bounds.y1 + 32 )
			y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

			if ( y > sdWorld.world_bounds.y2 - 32 )
			y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

			if ( ent.CanMoveWithoutOverlap( x, y, 1 ) )
			if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, this, null, sdCom.com_vision_blocking_classes ) )
			{
				ent.x = x;
				ent.y = y;
				sdSound.PlaySound({ name:'teleport', x:ent.x, y:ent.y, volume:0.5 });
				sdWorld.SendEffect({ x:ent.x, y:ent.y, type:sdEffect.TYPE_TELEPORT });
				sdWorld.UpdateHashPosition( ent, false );
				break;
			}
			
			if ( tr <= 0 )
			break;
		} while( true );
	}

	DisallowedEntitiesOnTop(ents = [], x = this.x ){
		// Checks for some additional entities on top
		// Used in beam projection Check
		for( let i = 0; i < ents.length; i++ )
		{
			if ( ents[ i ] !== this )
			{
				let ent = ents[ i ];
				// Check if entity intersects coordinates
				if ( x > ( ent.x + ent._hitbox_x1 ) && x < ( ent.x + ent._hitbox_x2 ) ) // Entity hitbox has X?
				{
					if ( this.y > ( ent.y + ent._hitbox_y2 ) && this.y - 200 < ( ent.y + ent._hitbox_y1 ) ) // Entity hitbox is in Y bounds?
					{
						// Check for whitelisted entities
						if ( !ent.IsPlayerClass() && ( ( ent.hmax || ent._hmax || 0 ) > 500 ) ) // Not a player, council humanoid etc
						{
							if ( this._last_event_entities.length === 0 )
							return true;
							else
							if ( this._last_event_entities.indexOf( ent._net_id ) === -1 ) // Not part of the spawned events?
							return true;
						}
					}
				}
			}
		}
		
		return false;
	}
	ExtraSerialzableFieldTest( prop )
	{
		if ( prop === '_last_event_entities' ) return true;

		return false;
	}
	AffectedByNullifier(){
		for ( let i = 0; i < this._last_event_entities.length; i++ )
		{
			let ent = sdEntity.entities_by_net_id_cache_map.get( this._last_event_entities[ i ] );
			if ( ent )
			{
				if ( ent.is( sdCouncilNullifier ) )
				return true;
			}
		}
	
		return false;
	}
	
	onThink( GSPEED ) // Class-specific, if needed
	{
		this.sy += sdWorld.gravity * GSPEED;
		
		this.ApplyVelocityAndCollisions( GSPEED, 0, true );

		if ( !sdWorld.is_server )
		return;
		
		
		if ( this.type === sdBeamProjector.TYPE_PYLON )
		{
			if ( this._notify_players_in <= 0 )
			{
				this._notify_players_in = 150;
				
				if ( this._last_event_entities.length > 0 )
				{
					let ent = sdEntity.entities_by_net_id_cache_map.get( this._last_event_entities[ 0 ] );
					if ( !ent || ent._is_being_removed ) // Main beam projector destroyed/despawned?
					{
						this._last_event_entities = [];
						// Despawn aswell
						sdSound.PlaySound({ name:'teleport', x:this.x, y:this.y, volume:0.5 });
						sdWorld.SendEffect({ x:this.x, y:this.y, type:sdEffect.TYPE_TELEPORT });
						this.remove();
						this._broken = false;
					}
				}
				else // Just in case
				{
					// Despawn aswell
						sdSound.PlaySound({ name:'teleport', x:this.x, y:this.y, volume:0.5 });
						sdWorld.SendEffect({ x:this.x, y:this.y, type:sdEffect.TYPE_TELEPORT });
						this.remove();
						this._broken = false;
				}
					
				
				for ( let i = 0; i < sdWorld.sockets.length; i++ )
				if ( sdWorld.sockets[ i ].character )
				{
					let desc = 'Attach a dark matter pylon onto the beam projector to speed up the progress!';
					sdTask.MakeSureCharacterHasTask({ 
						similarity_hash:'TRACK-'+this._net_id, 
						executer: sdWorld.sockets[ i ].character,
						target: this,
						mission: sdTask.MISSION_TRACK_ENTITY,				
						title: 'Attach dark matter pylon',
						description: desc
					});
				}
			}
			else
			this._notify_players_in -= GSPEED;
		
		
			return; // Do nothing else as pylon.
		}
		
		for ( let i = 0; i < this._last_event_entities.length; i++ )
		{
			let ent = sdEntity.entities_by_net_id_cache_map.get( this._last_event_entities[ i ] );
			if ( !ent || ent._is_being_removed )
			{
				this._last_event_entities.splice( i, 1 ); // Remove from array
				
				if ( this._added_difficulty > 0 ) // Add difficulty? Only if event entity spawned and was destroyed.
				{
					if ( this._friendly_ai_left > 0 )
					{
						this._spawned_ai = false; // Respawn an AI if it's allowed after event completion
						this._friendly_ai_left--;
					}
					this._added_difficulty--;
					this._drone_count += this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 25 : 30; // Add to drone spawn count when tasks are destroyed
					
					if ( this.progress < 15 )
					this._drone_count -= 5; // A little less drones on start
				
					if ( this.progress > 85 ) // A little more drones on end
					this._drone_count += 5;
					
					if ( this._spawn_drones_timer < 180 )
					this._spawn_drones_timer = 30;
					//if ( this._last_event_entities.length === 0 ) // Let's just spawn 1 event if 1 is still left
					this._spawn_event_timer = 30 * 60 + Math.random() * 30 * 20; // Spawn next event in 60-80 seconds
					
					/*
					if ( this.progress >= 50 ) // 2nd phase? Spawn a mini Council worm aswell
					if ( !sdWeather.only_instance._chill )
					{
						let worm = new sdSandWorm({ x:0, y:0 , kind:3, scale:0.5 });

						sdEntity.AddEntityToEntitiesArray( worm );

						{
							let x,y;
							let tr = 100;
							do
							{
								{
									x = this.x + 192 - ( Math.random() * 384 );

									if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
									x = sdWorld.world_bounds.x1 + 32 + 16 + 16 + ( Math.random() * 192 );

									if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
									x = sdWorld.world_bounds.x2 - 32 - 16 - 16 - ( Math.random() * 192 );
								}

								y = this.y + 192 - ( Math.random() * ( 384 ) );
								if ( y < sdWorld.world_bounds.y1 + 32 )
								y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

								if ( y > sdWorld.world_bounds.y2 - 32 )
								y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

								if ( worm.CanMoveWithoutOverlap( x, y, 0 ) )
								if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, worm, null, sdCom.com_vision_blocking_classes ) )
								//if ( !mech_entity.CanMoveWithoutOverlap( x, y + 32, 0 ) )
								//if ( sdWorld.last_hit_entity === null || ( sdWorld.last_hit_entity.GetClass() === 'sdBlock' && sdWorld.last_hit_entity.material === sdBlock.MATERIAL_GROUND ) )
								{
									worm.x = x;
									worm.y = y;

									sdSound.PlaySound({ name:'council_teleport', x:worm.x, y:worm.y, volume:0.5 });
									sdWorld.SendEffect({ x:worm.x, y:worm.y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(' + ~~( 170 ) + 'deg)' });

									//worm.SetTarget( this );


									sdWorld.UpdateHashPosition( worm, false );
									//console.log('worm spawned!');
									break;
								}


								tr--;
								if ( tr < 0 )
								{
									worm.remove();
									worm._broken = false;
									break;
								}
							} while( true );
						}
					}
					*/
				}
				break;
			}
		}
		
		// Check if nullified
		if ( !this.AffectedByNullifier() )
		this.enabled = true;
		
		if ( this._spawn_drones_timer > 0 )
		{
			this._spawn_drones_timer = Math.max( 0, this._spawn_drones_timer - GSPEED );
			if ( this._drones_to_spawn > 0 && this._spawn_drones_timer % 10 < 0.5 ) // Spawn drones in waves/bursts now
			{
				if ( this.HasPlayersNearby() ) // Only when players are near the projector
				if ( !sdWeather.only_instance._chill )
				{
					if ( this._drone_count > 15 && Math.random() < 0.035 ) // 3.5% chance to spawn a Council Liquidator if there's more than 15 left to spawn
					{
						let ent = new sdCouncilIncinerator({ x:0, y:0, type: sdCouncilIncinerator.TYPE_PLASMA });
						sdEntity.AddEntityToEntitiesArray( ent );
						let x,y;
						let tr = 100;
						do
						{
							x = this.x + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) ); // Potential spawn radius scales over attempts

							if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x1 + 64 + ( Math.random() * 192 );

							if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x2 - 64 - ( Math.random() * 192 );

							y = this.y + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) );
							if ( y < sdWorld.world_bounds.y1 + 32 )
							y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( y > sdWorld.world_bounds.y2 - 32 )
							y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( ent.CanMoveWithoutOverlap( x, y, 1 ) )
							if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, this, null, sdCom.com_vision_blocking_classes ) )
							{
								ent.x = x;
								ent.y = y;
								sdSound.PlaySound({ name:'council_teleport', x:ent.x, y:ent.y, volume:0.5 });
								sdWorld.SendEffect({ x:ent.x, y:ent.y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(' + ~~( 170 ) + 'deg)' });
								ent._follow_target = this;
								sdWorld.UpdateHashPosition( ent, false );
								
								this._drone_count -= 15;
								
								this._drones_to_spawn = 0;
								
								this._spawn_drones_timer = 450; // 15 seconds before drones come back
								//console.log('Liquidator spawned!');
								break;
							}

							tr--;
							if ( tr < 0 )
							{
								ent.remove();
								ent._broken = false;
								//spawned_event = false;
								break;
							}
						
						} while( true );
					}
					else				
					{
						let drone = new sdDrone({ x:0, y:0 , type: 18 });

						sdEntity.AddEntityToEntitiesArray( drone );
									
						let x,y;
						let tr = 100;
						do
						{
							{
								x = this.x + 256 - ( Math.random() * 512 );

								if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
								x = sdWorld.world_bounds.x1 + 64 + ( Math.random() * 192 );

								if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
								x = sdWorld.world_bounds.x2 - 64 - ( Math.random() * 192 );
							}

							y = this.y + 256 - ( Math.random() * ( 512 ) );
							if ( y < sdWorld.world_bounds.y1 + 32 )
							y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( y > sdWorld.world_bounds.y2 - 32 )
							y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( drone.CanMoveWithoutOverlap( x, y, 0 ) )
							if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, drone, null, sdCom.com_vision_blocking_classes ) )
							//if ( !mech_entity.CanMoveWithoutOverlap( x, y + 32, 0 ) )
							//if ( sdWorld.last_hit_entity === null || ( sdWorld.last_hit_entity.GetClass() === 'sdBlock' && sdWorld.last_hit_entity.material === sdBlock.MATERIAL_GROUND ) )
							{
								drone.x = x;
								drone.y = y;
								
								drone._look_x = x + 0.5 - Math.random();
								drone._look_y = y + 0.5 - Math.random();

								sdSound.PlaySound({ name:'council_teleport', x:drone.x, y:drone.y, volume:0.5 });
								sdWorld.SendEffect({ x:drone.x, y:drone.y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(' + ~~( 170 ) + 'deg)' });

								//if ( ( initiator._ai_team || -1 ) !== this._ai_team )
								// Target the beam projector sometimes
								if ( Math.random() < 0.35 )
								drone.SetTarget( this );
							
								drone._attack_timer = 10;

								sdWorld.UpdateHashPosition( drone, false );
								
								this._drone_count--;
								
								this._drones_to_spawn--;
								//console.log('Drone spawned!');
								break;
							}


							tr--;
							if ( tr < 0 )
							{
								drone.remove();
								drone._broken = false;
								break;
							}
						} while( true );
					}
				}
			}
		}
		if ( this._spawn_drones_timer === 0 )
		{
			if ( this._drone_count <= 0 )
			this._spawn_drones_timer = -1; // Disable timer
			else // Spawn drones
			{
				this._drones_to_spawn = 2;
				if ( this._drone_count < 55 )
				this._spawn_drones_timer = 200 + ( Math.random() * 60 );
				else
				if ( this._drone_count < 85 )
				this._spawn_drones_timer = 190 + ( Math.random() * 60 );
				else
				if ( this._drone_count < 105 )
				{
					this._spawn_drones_timer = 180 + ( Math.random() * 60 );
					this._drones_to_spawn = 4;
				}
				else
				{
					// Over 105 drones?
					this._spawn_drones_timer = 180 + ( Math.random() * 60 );
					this._drones_to_spawn = 5;
				}
				
				
				if ( this._last_event_entities.length < 1 ) // No "event" entity active?
				this._spawn_drones_timer -= 30; // Speed up a little
				else
				this._drones_to_spawn--; // 1 less drone while an "event" entity is active
				if ( this.pylons > 0 || this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ) // Pylons do make things harder, for a reward of course
				this._spawn_drones_timer -= 30; // Speed up a little
			
			}
		}

		if ( this.progress >= 100.1 ) // Remove it after players recieved their rewards
		{
			this.SpawnUnstableCores();
			this.remove();
		}
		if ( this._spawn_pylon_timer > 0 )
		this._spawn_pylon_timer -= GSPEED;
		else
		if ( this._pylons_to_spawn > 0 && this.type === sdBeamProjector.TYPE_PROJECTOR )
		{
			this._spawn_pylon_timer = 30 * 60 + ( 30 * Math.random() * 30 );
			let event_type = Math.floor( Math.random() * 4 );
			let ents = 0;
			let ents_tot = 1;

			while ( ents < ents_tot )
			{
				let ent = new sdBeamProjector({ x:0, y:0, type: sdBeamProjector.TYPE_PYLON });
			

				if ( event_type !== 0 ) // Not a Council Nullifier?
					{
						sdEntity.AddEntityToEntitiesArray( ent );
						let x,y;
						let tr = 100;
						do
						{
							x = this.x + 1000 + ( 200 - ( tr * 2 ) ) - ( Math.random() * ( 2400 - ( tr * 4 ) ) ); // Potential spawn radius scales over attempts

							if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x1 + 64 + ( Math.random() * 192 );

							if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x2 - 64 - ( Math.random() * 192 );

							y = this.y + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) );
							if ( y < sdWorld.world_bounds.y1 + 32 )
							y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( y > sdWorld.world_bounds.y2 - 32 )
							y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( ent.CanMoveWithoutOverlap( x, y, 1 ) )
							if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, this, null, sdCom.com_vision_blocking_classes ) )
							{
								ent.x = x;
								ent.y = y;
								ent._last_event_entities.push( this._net_id );
								sdSound.PlaySound({ name:'teleport', x:ent.x, y:ent.y, volume:0.5 });
								sdWorld.SendEffect({ x:ent.x, y:ent.y, type:sdEffect.TYPE_TELEPORT });
								sdWorld.UpdateHashPosition( ent, false );
								this._pylons_to_spawn--;
								
								break;
							}

							tr--;
							if ( tr < 0 )
							{
								ent.remove();
								ent._broken = false;
								break;
							}
						} while( true );
					}
				ents++;
			}
		}
		if ( this._spawn_event_timer > 0 )
		this._spawn_event_timer -= GSPEED * ( this.pylons === 3 ? 2 : this.pylons > 0 ? 1.5 : this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 2 : 1 ); // Faster "events" when pylons are attached, or big beam projector is in question
		else
		{
			// Teleport distant event entities to be nearby
			for ( let i = 0; i < this._last_event_entities.length; i++ )
			{
				let ent_to_tele = sdEntity.entities_by_net_id_cache_map.get( this._last_event_entities[ i ] );
				if ( !ent_to_tele.is( sdCouncilNullifier ) && sdWorld.Dist2D( this.x, this.y, ent_to_tele.x, ent_to_tele.y ) > 600 )
				this.TeleportDistantEntity( ent_to_tele );
			}
			
			
			this._spawn_event_timer = 30 * 60 * 8 + ( Math.random() * 30 * 60 * 4 ); // 8-12 minutes per event
			let event_type = Math.floor( Math.random() * 4 ); // Declared here in case of nullifier scenario
			let ents = 0;
			let ents_tot = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? ( this._last_event_entities.length === 0 ? 2 : 1 ) : 1;
			let spawned_events = 0;

			while ( ents < ents_tot )
			{
				let ent;
				event_type = Math.floor( Math.random() * 4 ); // Randomize event
				// Event type 0 is Council Nullifier, which spawns in the distance rather than next to the beam projector.
				
				if ( ( event_type === 0 && this._last_event_entities.length > 0 ) || this._nullifiers_to_spawn === 0 ) // Prevent multiple nullifiers, unless forced
				{
					if ( this.AffectedByNullifier() || this._nullifiers_to_spawn === 0 )
					event_type = 1 + Math.floor( Math.random() * 3 ); // Switch event
				}					
				
				if ( event_type === 1 ) // Council bomb?
				{
					// Check if there's enough time Left
					let enough_time = true;
					if ( this.type === sdBeamProjector.TYPE_PROJECTOR ) // 5 minutes or less disallows bomb spawn
					{
						let time_mult = 1; // Consider pylons since they speed up the progress
						if ( this.pylons === 1 || this.pylons === 3 )
						time_mult++;
						if ( this.pylons >= 2 )
						time_mult++;
						if ( ( 100 - this.progress ) / time_mult < 50 )
						enough_time = false;
					}
					if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
					{
						if ( ( 100 - this.progress ) < 25 )
						enough_time = false;
					}
					if ( enough_time && this._bombs_to_spawn > 0 )
					ent = new sdJunk({ x:0, y:0, type: sdJunk.TYPE_COUNCIL_BOMB, detonation_in: 30 * 60 * 4.5 });
					else
					event_type = 3; // Spawn incinerator instead
				}
				if ( event_type === 2 ) // Council portal machine?
								{
					// Check if there's enough time Left
					let enough_time = true;
					if ( this.type === sdBeamProjector.TYPE_PROJECTOR ) // 4 minutes or less disallows portal spawn
					{
						let time_mult = 1; // Consider pylons since they speed up the progress
						if ( this.pylons === 1 || this.pylons === 3 )
						time_mult++;
						if ( this.pylons >= 2 )
						time_mult++;
						if ( ( 100 - this.progress ) / time_mult < 40 )
						enough_time = false;
					}
					if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
					{
						if ( ( 100 - this.progress ) < 20 )
						enough_time = false;
					}
					if ( enough_time )
					ent = new sdCouncilMachine({ x:0, y:0, one_time_spawn: true, detonation_in: 30 * 60 * 3.5 });
					else
					event_type = 3; // Spawn incinerator instead
				}

				if ( event_type >= 3 ) // Council incinerator?
				ent = new sdCouncilIncinerator({ x:0, y:0 });
				

				if ( event_type !== 0 ) // Not a Council Nullifier?
					{
						sdEntity.AddEntityToEntitiesArray( ent );
						let x,y;
						let tr = 100;
						do
						{
							x = this.x + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) ); // Potential spawn radius scales over attempts

							if ( x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x1 + 64 + ( Math.random() * 192 );

							if ( x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x2 - 64 - ( Math.random() * 192 );

							y = this.y + 96 + ( 100 - tr ) - ( Math.random() * ( 292 - tr ) );
							if ( y < sdWorld.world_bounds.y1 + 32 )
							y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( y > sdWorld.world_bounds.y2 - 32 )
							y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

							if ( ent.CanMoveWithoutOverlap( x, y, 1 ) )
							if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, this, null, sdCom.com_vision_blocking_classes ) )
							{
								ent.x = x;
								ent.y = y;
								this._last_event_entities.push( ent._net_id ); // Net ID so it can save snapshot properly
								this._added_difficulty++;
								spawned_events++;
								sdSound.PlaySound({ name:'council_teleport', x:ent.x, y:ent.y, volume:0.5 });
								sdWorld.SendEffect({ x:ent.x, y:ent.y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(' + ~~( 170 ) + 'deg)' });
								
								sdWorld.UpdateHashPosition( ent, false );
								
								if ( event_type === 1 )
								this._bombs_to_spawn--;
								
								break;
							}

							tr--;
							if ( tr < 0 )
							{
								ent.remove();
								ent._broken = false;
								//spawned_event = false;
								break;
							}
						} while( true );
					}
				ents++;
			}
			if ( spawned_events < ents_tot || event_type === 0 ) // Didn't spawn one of the regular events (or event_type is 0)? Spawn a nullifier to halt progress instead
			{
				let nullifier = [];

				if ( this._nullifiers_to_spawn > 0 )
				sdWeather.SimpleSpawner({
					count: [ 1, 1 ],
					class: sdCouncilNullifier,
					store_ents: nullifier,
					near_entity: this,
					group_radius: 6000,
					min_air_height: -400, // Minimum free space above entity placement location
					aerial: true,
					aerial_radius: 128
				});
			
				if ( nullifier.length !== 0 ) // Spawned succesfully?
				{
					this._nullifiers_to_spawn--;
					
					nullifier[ 0 ]._ent_to_nullify = this;
					this._last_event_entities.push( nullifier[ 0 ]._net_id ); // Set as event entity
					this.enabled = false; // And disable itself until it nullifier is destroyed
					this._added_difficulty++;
					sdSound.PlaySound({ name:'council_teleport', x:nullifier[ 0 ].x, y:nullifier[ 0 ].y, volume:0.5 });
					sdWorld.SendEffect({ x:nullifier[ 0 ].x, y:nullifier[ 0 ].y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(' + ~~( 170 ) + 'deg)' });
				}
				else // Try again in a minute
				this._spawn_event_timer = 30 * 60 + Math.random() * 30 * 20; // Spawn next event in 60-80 seconds
					
			}
		}
		
		if ( !this._spawned_ai ) // Spawn random SD soldier which will stand near the beam projector
		{
			let sd_soldiers = 0;
			let sd_soldiers_tot = 1;

			let left_side = ( Math.random() < 0.5 );

			if ( !sdWeather.only_instance._chill )
			while ( sd_soldiers < sd_soldiers_tot )
			{

				let character_entity = new sdCharacter({ x:this.x, y:this.y, _ai_enabled:sdCharacter.AI_MODEL_TEAMMATE });

				sdEntity.AddEntityToEntitiesArray( character_entity );
				{
					let x,y;
					let tr = 100;
					do
					{
						if ( left_side )
						{
							x = this.x + 16 + 16 * sd_soldiers + ( Math.random() * 192 );

							if (x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x1 + 32 + 16 + 16 * sd_soldiers + ( Math.random() * 192 );

							if (x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x2 - 32 - 16 - 16 * sd_soldiers - ( Math.random() * 192 );
						}
						else
						{
							x = this.x - 16 - 16 * sd_soldiers - ( Math.random() * 192 );

							if (x < sdWorld.world_bounds.x1 + 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x1 + 32 + 16 + 16 * sd_soldiers + ( Math.random() * 192 );

							if (x > sdWorld.world_bounds.x2 - 32 ) // Prevent out of bound spawns
							x = sdWorld.world_bounds.x2 - 32 - 16 - 16 * sd_soldiers - ( Math.random() * 192 );
						}

						y = this.y + 192 - ( Math.random() * ( 384 ) );
						if ( y < sdWorld.world_bounds.y1 + 32 )
						y = sdWorld.world_bounds.y1 + 32 + 192 - ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

						if ( y > sdWorld.world_bounds.y2 - 32 )
						y = sdWorld.world_bounds.y1 - 32 - 192 + ( Math.random() * ( 192 ) ); // Prevent out of bound spawns

						if ( character_entity.CanMoveWithoutOverlap( x, y, 0 ) )
						if ( sdWorld.CheckLineOfSight( x, y, this.x, this.y, character_entity, null, sdCom.com_vision_blocking_classes ) )
						{
							character_entity.x = x;
							character_entity.y = y;

							sdFactions.SetHumanoidProperties( character_entity, sdFactions.FACTION_STAR_DEFENDERS );
							character_entity._ai_stay_near_entity = this;
							character_entity._ai_stay_distance = 64;
									
							sdSound.PlaySound({ name:'teleport', x:character_entity.x, y:character_entity.y, volume:0.5 });
							sdWorld.SendEffect({ x:character_entity.x, y:character_entity.y, type:sdEffect.TYPE_TELEPORT });

							const logic = ()=>
							{
								if ( character_entity.hea <= 0 )
								if ( !character_entity._is_being_removed )
								{
									sdSound.PlaySound({ name:'teleport', x:character_entity.x, y:character_entity.y, volume:0.5 });
									sdWorld.SendEffect({ x:character_entity.x, y:character_entity.y, type:sdEffect.TYPE_TELEPORT });
									character_entity.remove();
								}

								if ( character_entity._is_being_removed )
								clearInterval( logic, 1000 );
							
							};
									
							setInterval( logic, 1000 );
									
									
							break;
						}

						tr--;
						if ( tr < 0 )
						{
							character_entity.remove();
							character_entity._broken = false;
							break;
						}
					} while( true );
				}
					sd_soldiers++;
					this._spawned_ai = true;
			}
		}

		if ( this.enabled )
		{
			//let mult = this.pylons === 3 ? 3 : this.pylons > 0 ? 2 : 1; // Increase task speed when pylons are attached
			//this.progress = Math.min( 101, this.progress + ( GSPEED * mult / ( 3 * 6 * 20 ) ) ); // About 20 minutes to complete if it survives, faster with pylons
			// GSPEED = 30 per second. / 3 = 10 per second, / 6 = 100/60 -> / 20 = 100 / 1200 ( I think ) - Booraz
			
			// Progress now requires visiblity to the sky, for each pylon.
			if ( this._regen_timeout > 0 )
			this._regen_timeout -= GSPEED;
			else
			{
				this._regen_timeout = 20;
				let ents_on_top = sdWorld.GetAnythingNear( this.x, this.y - 128, 128 );
				{
					let mult = 1;
					//if ( sdWorld.CheckLineOfSight( this.x, this.y - 16, this.x, sdWorld.world_bounds.y1, this, sdCom.com_visibility_ignored_classes, null ) || sdWorld.last_hit_entity === null )
					if ( this.type === sdBeamProjector.TYPE_PROJECTOR )
					{
						if ( sdWeather.only_instance.TraceDamagePossibleHere( this.x, this.y - 16 ) && !this.DisallowedEntitiesOnTop( ents_on_top, this.x ) ) // Ensure no entities are blocking the beam
						{
							sdWorld.SendEffect({ x:this.x, y:this.y - 27, x2:this.x, y2:sdWorld.world_bounds.y1, type:sdEffect.TYPE_BEAM, color:'#333333' });
						}
						else
						{
							mult -= 1; // No progress without visiblity to the sky from pylons
							if ( sdWorld.last_hit_entity )
							sdWorld.SendEffect({ x:this.x, y:this.y - 27, x2:this.x, y2:sdWorld.last_hit_entity.y, type:sdEffect.TYPE_BEAM, color:'#333333' });
						}
						if ( this.pylons === 1 || this.pylons === 3 )
						{
							if ( sdWeather.only_instance.TraceDamagePossibleHere( this.x - 18, this.y - 16 ) && !this.DisallowedEntitiesOnTop( ents_on_top, this.x - 18 ) ) // Ensure no entities are blocking the beam
							{
								mult++;
								sdWorld.SendEffect({ x:this.x - 18, y:this.y - 27, x2:this.x - 18, y2:sdWorld.world_bounds.y1, type:sdEffect.TYPE_BEAM, color:'#333333' });
							}
							else
							{
								if ( sdWorld.last_hit_entity )
								sdWorld.SendEffect({ x:this.x - 18, y:this.y - 27, x2:this.x - 18, y2:sdWorld.last_hit_entity.y, type:sdEffect.TYPE_BEAM, color:'#333333' });
							}
						}
						if ( this.pylons >= 2 )
						{
							if ( sdWeather.only_instance.TraceDamagePossibleHere( this.x + 18, this.y - 16 ) && !this.DisallowedEntitiesOnTop( ents_on_top, this.x + 18 ) ) // Ensure no entities are blocking the beam
							{
								mult++;
								sdWorld.SendEffect({ x:this.x + 18, y:this.y - 27, x2:this.x + 18, y2:sdWorld.world_bounds.y1, type:sdEffect.TYPE_BEAM, color:'#333333' });
							}
							else
							{
								if ( sdWorld.last_hit_entity )
								sdWorld.SendEffect({ x:this.x + 18, y:this.y - 27, x2:this.x + 18, y2:sdWorld.last_hit_entity.y, type:sdEffect.TYPE_BEAM, color:'#333333' });
							}
						}
					}
					if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
					{
						let x_offset = -84;
						for ( let i = 0; i < 9; i++ )
						{
							if ( sdWeather.only_instance.TraceDamagePossibleHere( this.x + x_offset, this.y - 16 ) && !this.DisallowedEntitiesOnTop( ents_on_top, this.x + x_offset ) ) // Ensure no entities are blocking the beam
							sdWorld.SendEffect({ x:this.x + x_offset, y:this.y - 27, x2:this.x + x_offset, y2:sdWorld.world_bounds.y1, type:sdEffect.TYPE_BEAM, color:'#333333' });
							else
							mult -= 0.11;
						
							x_offset += 21;
						}
						if ( mult < 0.1 ) // All 9 beams are closed off?
						mult = 0; // No progress
					}
					if ( this.hea < this.hmax )
					this.hea = Math.min( this.hmax, this.hea + ( 2 * mult ) ); // About 6 HP per second, since it regenerates only when beams are sent
				
					if ( this.type === sdBeamProjector.TYPE_PROJECTOR )
					this.progress = Math.min( 101, this.progress + ( GSPEED * mult / ( 3 * 3 ) ) ); // 10 minutes without pylons
				
					if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
					this.progress = Math.min( 101, this.progress + ( GSPEED * mult / ( 3 * 6 ) ) ); // 20 minutes
				}
			}
		}
		if ( this._notify_players_in < 0 )
		{
			this._notify_players_in = 150;
			for ( let i = 0; i < sdWorld.sockets.length; i++ )
			if ( sdWorld.sockets[ i ].character && this.progress < 100 )
			{
				let diff = this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR ? 2 : 1;
				let desc = 'Protect the dark matter beam projector so it can try to shrink parts of the expanding black hole! Watch out for the Council!';
				sdTask.MakeSureCharacterHasTask({ 
					similarity_hash:'PROTECT-'+this._net_id, 
					executer: sdWorld.sockets[ i ].character,
					target: this,
					mission: sdTask.MISSION_PROTECT_ENTITY,				
					title: 'Protect dark matter beam projector',
					description: desc,
					difficulty: diff
				});
			}
			if ( !this._ai_told_player )
			{
				let players = sdWorld.GetAnythingNear( this.x, this.y, 128, null, [ 'sdCharacter', 'sdPlayerDrone' ] );
				for ( let i = 0; i < players.length; i++ )
				{
					if ( players[ i ]._ai && players[ i ]._ai_team === 0 && !this._ai_told_player ) // Is detected entity friendly AI?
					{
						this._ai_told_player = true;
						let potential_dialogue = sdWorld.AnyOf( [ 
							'Hope this thing does not malfunction...',
							'If we\'re really doing this, we need to make sure it has clear path to the sky.',
							'Hey, can you help me out with this thing? We might need backup soon.',
							'We have to be careful, the Council is onto us because of these devices.',
							'This device? Sends dark matter into the sky. We need to shrink the ever-expanding black hole!',
							'I would advise placing some turrets to provide cover for this thing.'
						] );
						players[ i ].Say( potential_dialogue, false, false, false );
						
						break;
					}
				}
			}
		}
		else
		this._notify_players_in -= GSPEED;
	}
	onMovementInRange( from_entity )
	{
		if ( !sdWorld.is_server )
		return;
		// Pylons should attach to the base beam projector, speeding up progress
		if ( this.type === sdBeamProjector.TYPE_PYLON )
		{
			if ( from_entity.is( sdBeamProjector ) )
			{
				if ( from_entity.type === sdBeamProjector.TYPE_PROJECTOR && from_entity.pylons < 3 ) // Not having both pylons?
				{
					if ( this.y + this._hitbox_y2 < from_entity.y + from_entity._hitbox_y1 + 2 )
					{
						if ( from_entity.pylons !== 1 && this.x < from_entity.x - 5 ) // Left pylon
						{
							from_entity.pylons = from_entity.pylons + 1;
							//from_entity._nullifiers_to_spawn++;
							this.remove();
							this._broken = false;
						}
						if ( from_entity.pylons !== 2 && this.x > from_entity.x + 5 ) // Right pylon
						{
							from_entity.pylons = from_entity.pylons + 2;
							//from_entity._nullifiers_to_spawn++;
							this.remove();
							this._broken = false;
						}
					}
				}
				
			}
		}
	}
	get title()
	{
		return 'Dark matter beam projector';
	}
	Draw( ctx, attached )
	{
		let xx = 0;
		
		if ( this.enabled )
		xx = 1;
		else
		xx = 3;
	
		if ( this.progress >= 100 )
		xx = 2;
	
		if ( this.type !== sdBeamProjector.TYPE_LARGE_PROJECTOR )
		{
			if ( this.type === sdBeamProjector.TYPE_PYLON )
			xx = 6;
		
			ctx.drawImageFilterCache( sdBeamProjector.img_bp, xx * 64, 0, 64,64, -32, -32, 64, 64 );
			
			if ( this.pylons > 0 && this.type === sdBeamProjector.TYPE_PROJECTOR ) // Additional pylons on the beam projector?
			{
				xx += 3;
				
				if ( this.pylons === 1 || this.pylons === 3 ) // Left pylon
				{
					ctx.drawImageFilterCache( sdBeamProjector.img_bp, xx * 64, 0, 64,64, -50, -47, 64, 64 );
				}
				if ( this.pylons >= 2 ) // Right pylon
				{
					ctx.drawImageFilterCache( sdBeamProjector.img_bp, xx * 64, 0, 64,64, -14, -47, 64, 64 );
				}
			}
			ctx.globalAlpha = 1;
			ctx.filter = sdWorld.GetCrystalHue( sdCrystal.anticrystal_value );
			//ctx.filter += ' saturate(' + (Math.round(( 2 )*10)/10) + ') brightness(' + 1 + ')';

			//if ( this.has_anticrystal )
			let y_offset = -44;
			if ( this.type === sdBeamProjector.TYPE_PYLON )
			y_offset = -29;
			ctx.drawImageFilterCache( sdBeamProjector.img_crystal, -16, y_offset, 32, 32 );
			if ( this.pylons > 0 && this.type === sdBeamProjector.TYPE_PROJECTOR ) // Additional pylons on the beam projector?
			{
				if ( this.pylons === 1 || this.pylons === 3 ) // Left pylon
				{
					ctx.drawImageFilterCache( sdBeamProjector.img_crystal, -34, y_offset, 32, 32 );
				}
				if ( this.pylons >= 2 ) // Right pylon
				{
					ctx.drawImageFilterCache( sdBeamProjector.img_crystal, 2, y_offset, 32, 32 );
				}
			}
		}
		else
		{
			if ( sdShop.isDrawing === true )
			ctx.drawImageFilterCache( sdBeamProjector.img_large_bp, xx * 224, 0, 228, 64, -42, 0, 84, 24 );
			else
			{
				ctx.drawImageFilterCache( sdBeamProjector.img_large_bp, xx * 224, 0, 224,64, -112, -32, 224, 64 );
				
				ctx.globalAlpha = 1;
				ctx.filter = sdWorld.GetCrystalHue( sdCrystal.anticrystal_value );
				let y_offset = -46;
				let x_offset = -100;
				for ( let i = 0; i < 9; i++ )
				{
					ctx.drawImageFilterCache( sdBeamProjector.img_crystal, x_offset, y_offset, 32, 32 );
					x_offset += 21;
				}
			}
		}
		ctx.globalAlpha = 1;
		ctx.filter = 'none';
	}
	DrawHUD( ctx, attached ) // foreground layer
	{
		//if ( !this.has_anticrystal )
		//sdEntity.Tooltip( ctx, "Dark matter beam projector (needs natural Anti-crystal) ", 0, -10 );
		//else
		//if ( this.has_players_nearby && this.no_obstacles )
		if ( this.type === sdBeamProjector.TYPE_PROJECTOR )
		sdEntity.Tooltip( ctx, "Dark matter beam projector", 0, -10 );
		if ( this.type === sdBeamProjector.TYPE_PYLON )
		sdEntity.Tooltip( ctx, "Dark matter pylon", 0, -10 );
		//else
		//sdEntity.Tooltip( ctx, "Dark matter beam projector (disabled)", 0, -10 );

		let w = 40;
		//if ( this.has_anticrystal )
		{
			ctx.fillStyle = '#000000';
			ctx.fillRect( 0 - w / 2, 0 - 32, w, 3 );

			ctx.fillStyle = '#FF0000';
			ctx.fillRect( 1 - w / 2, 1 - 32, ( w - 2 ) * Math.max( 0, this.hea / this.hmax ), 1 );
		}
		
		if ( this.progress < 100 )
		{
			
			ctx.fillStyle = '#000000';
			ctx.fillRect( 0 - w / 2, 0 - 28, w, 3 );
			
			ctx.fillStyle = '#aabbff';
			ctx.fillRect( 1 - w / 2, 1 - 28, ( w - 2 ) * Math.max( 0, this.progress / 100 ), 1 );
		}
	}
	onRemove() // Class-specific, if needed
	{
		this.onRemoveAsFakeEntity();
		//sdBeamProjector.projector_counter--; // Put in onRemoveAsFakeEntity() otherwise spawning it as admin will prevent it from spawning as event
		
		if ( this._broken )
		sdWorld.BasicEntityBreakEffect( this, 25, 3, 0.75, 0.75 );
	}
	onRemoveAsFakeEntity()
	{
		if ( this.type === sdBeamProjector.TYPE_PROJECTOR )
		sdBeamProjector.projector_counter--;
		
		if ( this.type === sdBeamProjector.TYPE_LARGE_PROJECTOR )
		sdBeamProjector.big_projector_counter--;
	}
}
//sdBeamProjector.init_class();

export default sdBeamProjector;
