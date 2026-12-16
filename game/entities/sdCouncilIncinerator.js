
/* global Infinity */

import sdWorld from '../sdWorld.js';
import sdSound from '../sdSound.js';
import sdEntity from './sdEntity.js';
import sdEffect from './sdEffect.js';
import sdGun from './sdGun.js';
import sdWater from './sdWater.js';
import sdCom from './sdCom.js';
import sdBullet from './sdBullet.js';
import sdBlock from './sdBlock.js';
import sdCharacter from './sdCharacter.js';
import sdCube from './sdCube.js';
import sdDrone from './sdDrone.js';
import sdJunk from './sdJunk.js';
import sdEnemyMech from './sdEnemyMech.js';
import sdTurret from './sdTurret.js';
import sdBaseShieldingUnit from './sdBaseShieldingUnit.js';
import sdStatusEffect from './sdStatusEffect.js';

class sdCouncilIncinerator extends sdEntity
{
	static init_class()
	{
		sdCouncilIncinerator.img_incinerator = sdWorld.CreateImageFromFile( 'sdCouncilIncinerator' );
		sdCouncilIncinerator.img_glow = sdWorld.CreateImageFromFile( 'hit_glow' );

		sdCouncilIncinerator.img_attack_indicator = sdWorld.CreateImageFromFile( 'lens_flare' );

		sdCouncilIncinerator.attack_indicator_filter = sdWorld.CreateSDFilter();
		sdWorld.ReplaceColorInSDFilter_v2( sdCouncilIncinerator.attack_indicator_filter, '#ffffff', '#ffff00' );
		
		sdCouncilIncinerator.incinerator_counter = 0;
		sdCouncilIncinerator.liquidator_counter = 0;
		
		sdCouncilIncinerator.death_duration = 30;
		sdCouncilIncinerator.post_death_ttl = 120;
		
		sdCouncilIncinerator.attack_range = 425;
		
		sdCouncilIncinerator.incinerate_attack_range = 164;
		
		sdCouncilIncinerator.TYPE_INCINERATOR = 0;
		sdCouncilIncinerator.TYPE_PLASMA = 1; // Smaller version which fires burning plasma.
		
		sdCouncilIncinerator.reusable_vision_blocking_entities_array = [ this.name ];
	
		sdWorld.entity_classes[ this.name ] = this; // Register for object spawn
	}
	get hitbox_x1() { return this.type === sdCouncilIncinerator.TYPE_PLASMA ? -13 : -23; }
	get hitbox_x2() { return this.type === sdCouncilIncinerator.TYPE_PLASMA ? 13 : 23; }
	get hitbox_y1() { return this.type === sdCouncilIncinerator.TYPE_PLASMA ? -13 : -23; }
	get hitbox_y2() { return this.type === sdCouncilIncinerator.TYPE_PLASMA ? 13 : 23; }
	
	get hard_collision() // For world geometry where players can walk
	{ return true; }
	
	constructor( params )
	{
		super( params );
		
		this.sx = 0;
		this.sy = 0;
		
		this._regen_timeout = 0;
		
		this.type = params.type || sdCouncilIncinerator.TYPE_INCINERATOR;
		
		this._hmax = this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 14000 : 4000;
		this.hea = this._hmax;

		this._ai_team = 3;
		this.tilt = 0;
		
		
		this.left_attack_anim = 0; // Left "turret" attack visual
		this.right_attack_anim = 0; // Right "turret" attack visual
		this.incinerator_attack_anim = 0; // Incinerate attack visual
		
		this._time_until_full_remove = 30 * 5 + Math.random() * 30 * 5; // 5-10 seconds to get removed
		
		this._current_target = null; // Now used in case of players engaging without meeting CanAttackEnt conditions
		this._follow_target = null;
		
		
		this._move_dir_x = 0; // Keep these from 0 to 1 in order to have line of sight checks not scale with speed
		this._move_dir_y = 0;
		this._move_dir_speed_scale = 1;
		
		this._move_dir_timer = 0;
		
		this._attack_timer = 0; // For target scan
		
		this._left_attack_timer = 0;
		this._right_attack_timer = 0;
		this._incinerate_attack_timer = 30 * 30;
		this._next_drone_spawn = 90; // Drones will stay near the incinerator and repair it
		this._current_minions_count = 0; // Minion counter
		this._max_drone_spawns = 12;
		
		this._veh_check_timer = 1;
		
		this.left_attack_an = 0;
		this.right_attack_an = 0;
		
		//this.attack_anim = 0;
		//this._aggressive_mode = false; // Causes dodging and faster movement
		//this._bullets = 150;
		// For homing

		
		this._alert_intensity = 0; // Grows until some value and only then it will shoot
		
		//this.matter_max = 5120; // It is much stronger than a basic worm yet it only dropped 1280 matter crystal shards
		//this.matter = this.matter_max;
		
		this._last_damage = 0; // Sound flood prevention
		
		if ( this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		sdCouncilIncinerator.incinerator_counter++;
	
		if ( this.type === sdCouncilIncinerator.TYPE_PLASMA )
		sdCouncilIncinerator.liquidator_counter++;
		
		
		this._last_seen_player = 0;
		

		//this.filter = 'hue-rotate(' + ~~( Math.random() * 360 ) + 'deg)';
	}
	SyncedToPlayer( character ) // Shortcut for enemies to react to players
	{
		if ( this.hea > 0 )
		if ( character.hea > 0 )
		{
			if ( this._last_seen_player < sdWorld.time - 1000 * 60 * 5 ) // Once per 5 minutes
			sdSound.PlaySound({ name:'enemy_mech_alert', x:this.x, y:this.y, volume:1.5, pitch:4 });
		
			this._last_seen_player = sdWorld.time;
		}
	}
	/*GetBleedEffect()
	{
		return sdEffect.TYPE_BLOOD_GREEN;
	}*/
	/*GetBleedEffectFilter()
	{
		return this.filter;
	}*/
	CanAttackEnt( ent )
	{
		if ( ent.GetClass() !== 'sdCharacter' )
		{
			if ( typeof ent._ai_team !== 'undefined' ) // Does a potential target belong to a faction?
			{
				if ( ent._ai_team !== this._ai_team && ( ( ent._hea || ent.hea || -1 ) > 0 ) ) // Is this not a friendly faction? And is this close enough? (And is it alive?)
				return true; // Target it
			}
			else
			return true; // Target it
		}
		else
		{
			if ( ( ent === this._current_target && ent._ai_team !== this._ai_team ) || ent.build_tool_level >= 15  )
			return true;
			else
			{
				if ( ( ( ent.build_tool_level >= 15 && ent._ai_team === 0 ) && ent._ai_team !== this._ai_team ) || ( ent._ai_enabled !== sdCharacter.AI_MODEL_NONE && ent._ai_team !== this._ai_team ) )
				{
					this._current_target = ent;
					return true; // Only players have mercy from incinerators
				}
			}
		}
		
		return false;
	}
	GetRandomEntityNearby() // Scans random area on map for potential entities
	{
		if ( this._follow_target ) 
		return this._follow_target; // If there is already a target it follows, it should stick to it.

		/*let x = sdWorld.world_bounds.x1 + Math.random() * ( sdWorld.world_bounds.x2 - sdWorld.world_bounds.x1 );
		let y = sdWorld.world_bounds.y1 + Math.random() * ( sdWorld.world_bounds.y2 - sdWorld.world_bounds.y1 );
		
		let targets_raw = sdWorld.GetAnythingNear( this.x, this.y, 256, null, [ 'sdCharacter', 'sdPlayerDrone', 'sdPlayerOverlord', 'sdTurret' , 'sdCube', 'sdDrone', 'sdCommandCentre', 'sdCouncilIncinerator', 'sdOverlord', 'sdSpider' ] );
		for ( let i = 0; i < targets_raw.length; i++ )
		{
			i = Math.round( Math.random() * targets_raw.length ); // Randomize it
			return targets_raw[ i ];
		}*/
		
		
		let e = sdEntity.GetRandomEntity();
		
		if ( e )
		if ( sdCom.com_faction_attack_classes.indexOf( e.GetClass() ) !== -1 || e.is( sdBaseShieldingUnit ) ) // It should also attack bases
		if ( e.IsVisible( this ) )
		if ( e.IsTargetable( this ) )
		{
			return e;
		}
		
		return null;
	}
	IsEnemy( target )
	{
		// Trying to stop it from destroying whole ground within the area
		if ( target.is( sdBlock ) )
		{
			if ( !target._natural )
			{
				return true;
			}
			
			// Allow attacking dirt in between target and this boss
			if ( this._current_target )
			if ( this._current_target.IsPlayerClass() )
			{
				if ( sdWorld.inDist2D_Boolean( ( this.x + this._current_target.x ) / 2, ( this.y + this._current_target.y ) / 2, target.x+target.width/2, target.y+target.height/2, sdWorld.Dist2D( this.x, this.y, this._current_target.x, this._current_target.y ) / 2 ) )
				{
					return true;
				}
			}
		}
		
		if ( target.GetClass() !== 'sdCharacter' && target.GetClass() !== 'sdDrone' &&
			 target.GetClass() !== 'sdJunk' && target.GetClass() !== 'sdSandWorm' &&
			 target.GetClass() !== 'sdCouncilMachine' && target.GetClass() !== 'sdCouncilIncinerator' )
		return true;
		else
		{
			if ( target.GetClass() === 'sdCharacter' || target.GetClass() === 'sdDrone' )
			if ( target._ai_team !== this._ai_team )
			return true;
			if ( target.GetClass() === 'sdSandWorm' )
			{				// TODO : add AI team to council worm without breaking regular worms
				if ( target.kind !== 3 ) // This should do it?
				return true;
			}
		
			if ( target.GetClass() === 'sdJunk' )
			if ( target.type !== sdJunk.TYPE_COUNCIL_BOMB )
			return true;
		}
		
		return false;
	}
	IncinerationAttack(){
		let attack_entities = sdWorld.GetAnythingNear( this.x, this.y, sdCouncilIncinerator.incinerate_attack_range );
	
		if ( attack_entities.length > 0 )
		for ( let i = 0; i < attack_entities.length; i++ )
		{
			let e = attack_entities[ i ];
			if ( !e._is_being_removed )
			{
				if ( e.IsTargetable( this ) && this.IsEnemy( e ) ) // Don't set other council stuff on fire
				{
					{
						let xx = e.x + ( e._hitbox_x1 + e._hitbox_x2 ) / 2;
						let yy = e.y + ( e._hitbox_y1 + e._hitbox_y2 ) / 2;
						if ( !sdWorld.CheckLineOfSight( this.x, this.y, xx, yy, this ) )
						{
							if ( sdWorld.last_hit_entity )
							{
								if ( e === sdWorld.last_hit_entity ) 
								{
									let temp = 300;
									
									if ( typeof e.hea !== 'undefined' )
									temp = e.hea * 15; // Scale temperature with health
									if ( typeof e._hea !== 'undefined' )
									temp = e._hea * 15; // Scale temperature with health
								
									e.DamageWithEffect( 10, this );
									e.ApplyStatusEffect({ type: sdStatusEffect.TYPE_TEMPERATURE, t:temp, initiator: this }); // Set enemy on fire
									//sdWorld.SendEffect({ x:this.x, y:this.y, x2:e.x, y2:e.y , type:sdEffect.TYPE_BEAM, color:'#ff0000' });
									//this.incinerator_attack_anim = 30;
								}
							}
						}
					}
				}
			}
		}
		
		sdWorld.SendEffect({ 
			x:this.x, 
			y:this.y, 
			radius: 16, 
			damage_scale: 0,
			type:sdEffect.TYPE_EXPLOSION,
			armor_penetration_level: 0,
			owner:this,
			color:'#ff0000'
		});
	}
	GetBleedEffectDamageMultiplier()
	{
		return sdEffect.TYPE_GLOW_HIT;
	}
	GetHitDamageMultiplier( x, y )
	{
		if ( this.hea > 0 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		{
			var an = this.tilt / 100;
			let di_to_head = sdWorld.Dist2D( x, y, this.x + Math.cos( an ) * this._hitbox_x2, this.y + Math.sin( an ) * this.hitbox_x2 );
			// let di_to_body = sdWorld.Dist2D( x, y, this.x, this.y );

			if ( di_to_head < 8 )
			return 4;
		}

		return 1;
	}
	Damage( dmg, initiator=null, headshot=false )
	{
		if ( !sdWorld.is_server )
		return;
	
		//if ( dmg <= 10 ) // This is unneeded since this thing gives like 20 score when destroyed
		//return;
		if ( initiator )
		{
			if ( initiator.GetClass() === 'sdCharacter' )
			if ( initiator._ai_team === 0 ) // Only target players
			this._current_target = initiator;

			if ( initiator.GetClass() !== 'sdCouncilIncinerator' && ( !initiator._ai_team || initiator._ai_team !== this._ai_team ) )
			this._follow_target = initiator;
		}

		dmg = Math.abs( dmg );
		
		//if ( this.incinerator_attack_anim > 0 )
		//dmg = dmg * 2; // 2x damage recieved while in ignition phase
		// It has a weakpoint at all times, no need to make this a thing anymore
		
		let old_hp = this.hea;
		
		let was_alive = this.hea > 0;
		
		this.hea -= dmg;
		
		if ( this.hea > 0 )
		{
			/*if ( Math.ceil( this.hea / this._hmax * 10 ) !== Math.ceil( old_hp / this._hmax * 10 ) )
			{
				sdSound.PlaySound({ name:'enemy_mech_hurt', x:this.x, y:this.y, volume:3, pitch:2 });

				let drone = new sdDrone({ x: this.x, y: this.y, type: sdDrone.DRONE_SETR, _ai_team: this._ai_team }); // We do a little trolling

				drone.sx = ( Math.random() - Math.random() ) * 10;
				drone.sy = ( Math.random() - Math.random() ) * 10;

				// Make sure drone has any speed when deployed so drones don't get stuck into each other
				if ( Math.abs( drone.sx ) < 0.5 )
				drone.sx *= 10;
				if ( Math.abs( drone.sy ) < 0.5 )
				drone.sy *= 10;

				drone._ignore_collisions_with = this; // Make sure it can pass through the destroyer 

				sdEntity.AddEntityToEntitiesArray( drone );

				//sdSound.PlaySound({ name:'gun_spark', x:this.x, y:this.y, volume:1.25, pitch:0.1 });
			}*/
			
			
			if ( sdWorld.time > this._last_damage + 50 )
			{
				this._last_damage = sdWorld.time;
				sdSound.PlaySound({ name:'world_hit', x:this.x, y:this.y, volume:Math.min( 1, dmg / 200 ) });

				if ( headshot )
				{
					let an = this.tilt / 100 + ( Math.PI / 2 * ( sdWorld.time % 1000 < 500 ) ? 1 : -1 );
					this.Impulse( Math.cos( an ) * this.mass * 3, Math.sin( an ) * this.mass * 3 );
				}
			}
			
			//if ( this.hea <= 400 )
			//sdSound.PlaySound({ name:'hover_lowhp', x:this.x, y:this.y, volume:1 });
		}
		
		this._regen_timeout = Math.max( this._regen_timeout, 30 * 60 );
		
		if ( this.hea <= 0 && was_alive )
		{	
			//sdSound.PlaySound({ name:'enemy_mech_death3', x:this.x, y:this.y, volume:2 , pitch:2 });
			
			sdSound.PlaySound({ name:'hover_explosion', x:this.x, y:this.y, volume:2 });
			//this.death_anim = 1;
			
			this.GiveScoreToLastAttacker( sdEntity.SCORE_REWARD_BOSS );
		
			let that = this;
			for ( var i = 0; i < 3; i++ )
			{
				let an = Math.random() * Math.PI * 2;
				let d = ( i === 0 ) ? 0 : Math.random() * 3;
				let r = ( i === 0 ) ? 30 : ( 5 + Math.random() * 3 );

				setTimeout( ()=>
				{
					if ( !that._is_being_removed || i === 0 )
					{
						var a = Math.random() * 2 * Math.PI;
						var s = Math.random() * 10;

						var k = 1;

						var x = that.x + that._hitbox_x1 + Math.random() * ( that._hitbox_x2 - that._hitbox_x1 );
						var y = that.y + that._hitbox_y1 + Math.random() * ( that._hitbox_y2 - that._hitbox_y1 );

						that.sx -= Math.sin( an ) * d * r * 0.005;
						that.sy -= Math.cos( an ) * d * r * 0.005;

						sdWorld.SendEffect({ x: x, y: y, type:sdEffect.TYPE_ROCK, sx: that.sx*k + Math.sin(a)*s, sy: that.sy*k + Math.cos(a)*s });
						sdWorld.SendEffect({ 
							x: that.x + Math.sin( an ) * d, 
							y: that.y + Math.cos( an ) * d, 
							radius: r, 
							damage_scale: 1, 
							type: sdEffect.TYPE_EXPLOSION,
							owner: that,
							can_hit_owner: true,
							color: sdEffect.default_explosion_color 
						});
					}
				}, i * 150 );
			}
		}
			
		//if ( this.hea < -this._hmax / 80 * 100 )
		//this.remove();
	}
	
	get mass() { return 200; }
	Impulse( x, y )
	{
		this.sx += x / ( this.mass );
		this.sy += y / ( this.mass );
	}
	/*Impact( vel ) // fall damage basically
	{
		// less fall damage
		if ( vel > 10 )
		{
			this.DamageWithEffect( ( vel - 4 ) * 15 );
		}
	}*/
	onThink( GSPEED ) // Class-specific, if needed
	{
		if ( this.hea <= 0 )
		{
			this.sy += sdWorld.gravity * GSPEED;
			this.tilt += ( this.sx / 3 ) * GSPEED;
			if ( sdWorld.is_server )
			{
				if ( this.hea <= 0 )
				this._time_until_full_remove -= GSPEED;

				if ( this._time_until_full_remove <= 0 )
				{
					let r = Math.random();
					let shards = 2 + Math.round( Math.random() * 3 );
					
					if ( this.type === sdCouncilIncinerator.TYPE_PLASMA )
					shards -= 2; // 0-3 shards
			
					if ( r < 0.1 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR ) // 10% chance
					{
						let x = this.x;
						let y = this.y;
						let sx = this.sx;
						let sy = this.sy;

						setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...

							let random_value = Math.random();

							let gun;

							//if ( random_value < 0.45 )
							//gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_BUILDTOOL_UPG });
							//else
							{
								gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_COUNCIL_IMMOLATOR });
							}

							gun.sx = sx;
							gun.sy = sy;
							sdEntity.AddEntityToEntitiesArray( gun );

						}, 500 );
					}
					r = Math.random(); // Reroll RNG
					if ( ( r < 0.03 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR ) || ( r < 0.006 && this.type === sdCouncilIncinerator.TYPE_PLASMA ) ) // 3% chance to drop Exalted core, 0.6% if plasma/Liquidator
					{
						let x = this.x;
						let y = this.y;
						let sx = this.sx;
						let sy = this.sy;

						setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...

							let random_value = Math.random();

							let gun;

							//if ( random_value < 0.45 )
							//gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_BUILDTOOL_UPG });
							//else
							{
								gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_EXALTED_CORE });
							}

							gun.sx = sx;
							gun.sy = sy;
							sdEntity.AddEntityToEntitiesArray( gun );

						}, 500 );
					}
					
					while ( shards > 0 )
					{
						let x = this.x;
						let y = this.y;
						let sx = this.sx;
						let sy = this.sy;

						setTimeout(()=>{ // Hacky, without this gun does not appear to be pickable or interactable...

							let random_value = Math.random();

							let gun;

							gun = new sdGun({ x:x, y:y, class:sdGun.CLASS_METAL_SHARD });

							gun.sx = sx + Math.random() - Math.random();
							gun.sy = sy + Math.random() - Math.random();
							sdEntity.AddEntityToEntitiesArray( gun );

						}, 500 );
						shards--;
					}
					this.remove();
					return;
				}
			}
		}
		else
		{
			this.sx = sdWorld.MorphWithTimeScale( this.sx, 0, 0.88, GSPEED );
			this.sy = sdWorld.MorphWithTimeScale( this.sy, 0, 0.88, GSPEED );
			
			//this.matter = Math.min( this.matter_max, this.matter + GSPEED * 0.001 * this.matter_max / 80 );
			
			if ( sdWorld.is_server )
			{
				if ( !this._follow_target || this._follow_target._is_being_removed )
				{
					this._follow_target = null;
				
					//this._follow_target = this.GetRandomEntityNearby();
				}
				
				if ( this._veh_check_timer > 0 ) // Vehicle and turret disabling mechanic
				this._veh_check_timer = Math.max( 0, this._veh_check_timer - GSPEED );
				else
				if ( this._veh_check_timer === 0 ) // This fight should be more personal. Vehicles and turrets are too easy to use.
				{
					this._veh_check_timer = 6;
					if ( this._follow_target ) // Target exists?
					{
						if ( sdWorld.Dist2D( this.x, this.y, this._follow_target.x, this._follow_target.y ) < sdCouncilIncinerator.attack_range )
						{
							let target_ent = this._follow_target;
							let disabled_ent = false;
							if ( sdWorld.CheckLineOfSight( this.x, this.y, this._follow_target.x, this._follow_target.y, this, null, sdCom.com_vision_blocking_classes ) )
							{
								// Requires line of sight check for vehicles
								if ( target_ent.driver_of && typeof target_ent.driver_of.disabled_timeout !== 'undefined' )
								{
									// Apply "EMP" like effect which disables vehicle over time, rather than instantly
									{
										target_ent.driver_of.disabled_timeout += this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 100 : 20;
										sdCrystal.ZapLine( this.x, this.y, target_ent.driver_of.x, target_ent.driver_of.y, '#FFFFFF' );
										disabled_ent = true;
									}
								}
								if ( target_ent.IsVehicle() && typeof target_ent.disabled_timeout !== 'undefined' )
								{
									// Apply "EMP" like effect which disables vehicle over time, rather than instantly
									{
										target_ent.disabled_timeout += this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 100 : 20;
										sdCrystal.ZapLine( this.x, this.y, target_ent.x, target_ent.y, '#FFFFFF' );
										disabled_ent = true;
									}
								}
							}
							if ( target_ent.is( sdTurret ) ) // Turret?
							{
								// Should probably disable in AOE radius these.
								let nears = sdWorld.GetAnythingNear( target_ent.x, target_ent.y, 96 );
								for ( let i = 0; i < nears.length; i++ )
								{
									let ent = nears[ i ];
									if ( ent.is( sdTurret ) )
									if ( !ent.disabled )
									{
										ent.disabled = true;
										ent._disabled_timeout = this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 30 * 60 * 5 : 30 * 60; // 5 minutes if incinerator, 1 if liquidator
										sdCrystal.ZapLine( this.x, this.y, ent.x, ent.y, '#FFFFFF' );
										disabled_ent = true;
									}
								}
							}
							if ( disabled_ent )
							{
								sdSound.PlaySound({ name:'bsu_attack', x:this.x, y:this.y, volume:0.75, pitch: 3 });
							}
						}
					}
				}
				
				if ( this._next_drone_spawn > 0 )
				this._next_drone_spawn -= GSPEED;
				else
				if ( this._current_minions_count < 3 )
				if ( this._max_drone_spawns > 0 )
				if ( this.hea < this._hmax / 2 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
				{	
					this._next_drone_spawn = 450 + ( Math.random() * 150 ); // 15 - 20 seconds
					this._max_drone_spawns--;
					
					let drone_type = ( this.hea <= this._hmax / 2 ) ? sdDrone.DRONE_COUNCIL : sdDrone.DRONE_COUNCIL_ATTACK; // If it has enough health, spawn attack drones, else spawn healers
					
					let drone = new sdDrone({ x: this.x - 96 + ( Math.random() * 192 ), y: this.y - 96 + ( Math.random() * 192 ), type: drone_type, _ai_team: this._ai_team, minion_of: this }); // We do a little trolling
					sdEntity.AddEntityToEntitiesArray( drone );

					// Make sure drone has any speed when deployed so drones don't get stuck into each other
					if ( Math.abs( drone.sx ) < 0.5 )
					drone.sx *= -0.1;
					if ( Math.abs( drone.sy ) < 0.5 )
					drone.sy *= 0.1;

					//drone._ignore_collisions_with = this; // Make sure it can pass through the immolator


					if ( drone.CanMoveWithoutOverlap( drone.x, drone.y, 0 ) && sdWorld.CheckLineOfSight( this.x, this.y, drone.x, drone.y, this, null, sdCom.com_vision_blocking_classes ) )
					{
						sdSound.PlaySound({ name:'teleport', x:drone.x, y:drone.y, volume:0.5 });
						sdWorld.SendEffect({ x:drone.x, y:drone.y, type:sdEffect.TYPE_TELEPORT, filter:'hue-rotate(170deg)' });

						sdWorld.UpdateHashPosition( drone, false );
						//this._current_minions_count++; // Bad - increase minion count from sdDrone instead
						if ( drone.type === sdDrone.DRONE_COUNCIL )
						drone.SetTarget( this ); // Make sure drones stay near the immolator
					}
					else
					{
						drone.remove(); // Otherwise they get stuck in walls or spawn through walls
						drone._broken = false;
					}
				}
				
				

				if ( this._regen_timeout <= 0 )
				if ( this.hea < this._hmax ) 
				this.hea += GSPEED; // Give them health regen if not taking damage over min
				if ( this._regen_timeout > 0 )
				this._regen_timeout -= GSPEED;
				if ( this._move_dir_timer <= 0 )
				{
					this._move_dir_timer = 5;

					let closest = null;
					let closest_di = Infinity;
					let closest_di_real = Infinity;

					{
						let target;
						this._follow_target = this.GetRandomEntityNearby();
						if ( this._follow_target )
						target = this._follow_target;
						if ( target )
						{
							let has_hp = false; // Is the potential target alive?
							if ( typeof target._hea !== 'undefined' )
							if ( target._hea > 0 )
							has_hp = true;

							if ( typeof target.hea !== 'undefined' )
							if ( target.hea > 0 )
							has_hp = true;

							if ( has_hp )
							{
								let di = sdWorld.Dist2D( this.x, this.y, target.x, target.y );
								let di_real = di;
							
								//if ( sdEnemyMech.IsTargetFriendly( sdEntity.entities[ i ] ) )
								//di += 1000;
							
								if ( di < closest_di )
								{
									closest_di = di;
									closest_di_real = di_real;
									closest = target;
									this._follow_target = target;
								}
							}
						}
					}

					if ( closest )
					{
						// Get closer
						let an_desired = Math.atan2( closest.y - this.y, closest.x - this.x ) - 0.5 + Math.random();


						this._move_dir_x = Math.cos( an_desired );
						this._move_dir_y = Math.sin( an_desired );
						this._move_dir_speed_scale = ( this.hea < this._hmax / 2 ) ? 10 : 5;
						
						if ( this._incinerate_attack_timer > 30 * 5 )
						if ( closest_di_real < sdCouncilIncinerator.attack_range ) // close enough to dodge obstacles
						{
							let an = Math.random() * Math.PI * 2;

							this._move_dir_x = Math.cos( an );
							this._move_dir_y = Math.sin( an );
							this._move_dir_speed_scale =  ( this.hea < this._hmax / 2 ) ? 4 : 2;

							if ( !sdWorld.CheckLineOfSight( this.x, this.y, closest.x, closest.y, this, sdCom.com_visibility_ignored_classes, null ) )
							{
								let counter = this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? sdCouncilIncinerator.incinerator_counter : this.type === sdCouncilIncinerator.TYPE_PLASMA ? sdCouncilIncinerator.liquidator_counter : 1;
								counter = Math.max( 1, counter ); // Prevent division by 0
								for ( let ideas = Math.max( 5, 40 / counter ); ideas > 0; ideas-- )
								{
									var a1 = Math.random() * Math.PI * 2;
									var r1 = Math.random() * 200;

									var a2 = Math.random() * Math.PI * 2;
									var r2 = Math.random() * 200;

									if ( sdWorld.CheckLineOfSight( this.x, this.y, this.x + Math.cos( a1 ) * r1, this.y + Math.sin( a1 ) * r1, this, sdCom.com_visibility_ignored_classes, null ) )
									{
										if ( sdWorld.CheckLineOfSight( closest.x, closest.y, this.x + Math.cos( a1 ) * r1, this.y + Math.sin( a1 ) * r1, this, sdCom.com_visibility_ignored_classes, null ) )
										{
											// Can attack from position 1

											this._move_dir_x = Math.cos( a1 );
											this._move_dir_y = Math.sin( a1 );
											this._move_dir_speed_scale =  ( this.hea < this._hmax / 2 ) ? 8 : 4;

											this._move_dir_timer = r1;

											//sdWorld.SendEffect({ x:this.x + Math.cos( a1 ) * r1, y:this.y + Math.sin( a1 ) * r1, type:sdEffect.TYPE_WALL_HIT });
											break;
										}
										else
										{
											if ( sdWorld.CheckLineOfSight( this.x + Math.cos( a1 ) * r1, 
																		   this.y + Math.sin( a1 ) * r1, 
																		   this.x + Math.cos( a1 ) * r1 + Math.cos( a2 ) * r2, 
																		   this.y + Math.sin( a1 ) * r1 + Math.sin( a2 ) * r2, this, sdCom.com_visibility_ignored_classes, null ) )
											{
												if ( sdWorld.CheckLineOfSight( closest.x, closest.y, 
																			   this.x + Math.cos( a1 ) * r1 + Math.cos( a2 ) * r2, 
																			   this.y + Math.sin( a1 ) * r1 + Math.sin( a2 ) * r2, this, sdCom.com_visibility_ignored_classes, null ) )
												{
													// Can attack from position 2, but will move to position 1 still

													this._move_dir_x = Math.cos( a1 );
													this._move_dir_y = Math.sin( a1 );
													this._move_dir_speed_scale =  ( this.hea < this._hmax / 2 ) ? 8 : 4;

													this._move_dir_timer = r1;
													
													break;
												}
											}
										}
									}
								}
							}
							else
							{

								//sdWorld.SendEffect({ x:this.x, y:this.y, type:sdEffect.TYPE_WALL_HIT });
							
							}
						}
					}
					else
					{
						let an = Math.random() * Math.PI * 2;

						this._move_dir_x = Math.cos( an );
						this._move_dir_y = Math.sin( an );
						this._move_dir_speed_scale =  ( this.hea < this._hmax / 2 ) ? 1 : 0.5;
					}
				}
				else
				this._move_dir_timer -= GSPEED;
			}
		
			let v = 0.1;
			if ( this.incinerator_attack_anim > 0 ) // Slow down the entity during incinerator attack
			v *= ( this.incinerator_attack_anim / 90 );
				
			if ( 
					this.y > sdWorld.world_bounds.y1 + 200 &&
					sdWorld.CheckLineOfSight( this.x, this.y, this.x + this._move_dir_x * 50, this.y + this._move_dir_y * 50, this, sdCom.com_visibility_ignored_classes, null ) &&  // Can move forward
				( 
				   this._attack_timer > 0 ||
				   !sdWorld.CheckLineOfSight( this.x, this.y, this.x + this._move_dir_x * 200, this.y + this._move_dir_y * 200, this, sdCom.com_visibility_ignored_classes, null ) || // something is in front in distance
				   !sdWorld.CheckLineOfSight( this.x, this.y, this.x - this._move_dir_x * 100, this.y - this._move_dir_y * 100, this, sdCom.com_visibility_ignored_classes, null ) || // allow retreat from wall behind
				   !sdWorld.CheckLineOfSight( this.x, this.y, this.x - this._move_dir_y * 100, this.y + this._move_dir_x * 100, this, sdCom.com_visibility_ignored_classes, null ) || // side
				   !sdWorld.CheckLineOfSight( this.x, this.y, this.x + this._move_dir_y * 100, this.y - this._move_dir_x * 100, this, sdCom.com_visibility_ignored_classes, null ) // side
				   ) )
			{
				
				this.sx += this._move_dir_x * this._move_dir_speed_scale * ( v ) * GSPEED;
				this.sy += this._move_dir_y * this._move_dir_speed_scale * ( v ) * GSPEED;
			}
			else
			{
				this._move_dir_timer = 0;
				this.sy += 0.1 * GSPEED;
			}
			
			if ( sdWorld.is_server )
			{
				
				this.tilt += GSPEED;
				
				if ( this._incinerate_attack_timer <= 30 * 5 && this._follow_target )
				{
					//if ( this._incinerate_attack_timer <= 0 ||
					if ( sdWorld.inDist2D_Boolean( this.x, this.y, this._follow_target.x, this._follow_target.y, sdCouncilIncinerator.incinerate_attack_range * 0.75 ) )
					{
						this.incinerator_attack_anim = 90; //
						sdSound.PlaySound({ name:'crystal_combiner_start', x:this.x, y:this.y, volume:2, pitch:2 });
					}

					if ( this._incinerate_attack_timer <= 0 || this.incinerator_attack_anim > 0 )
					this._incinerate_attack_timer = 30 * 30; // 30 seconds
				}

				if ( this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
				{
					if ( this._follow_target && this.CanAttackEnt( this._follow_target ) && ( this._follow_target.hea || this._follow_target._hea || 0 ) > 0 &&
						 ( this._follow_target.IsPlayerClass() || ( this._follow_target.hmax || this._follow_target._hmax || 0 ) >= this._hmax / 10 ) )
					this._incinerate_attack_timer -= GSPEED;
				
					if ( this.incinerator_attack_anim > 0 )
					{
						this.incinerator_attack_anim = Math.max( 0, this.incinerator_attack_anim - GSPEED );
						if ( this.incinerator_attack_anim <= 30 && ( ( Math.round( this.incinerator_attack_anim % 10 ) === 1 ) ) ) // Should happen 3 times, at 21, 11 and 1
						this.IncinerationAttack();
					}
					else
					if ( this.incinerator_attack_anim > 0 )
					this.incinerator_attack_anim -= GSPEED;
				}
			
				// Move around
				// This overrides previous movement code, preventing it from approaching targets to use its close-range attack
				/*{
					let an_desired;
					if ( this._move_dir_timer <= 0 )
					//if ( !this._follow_target )
					{
						an_desired = Math.random() * Math.PI * 2;
						this._move_dir_x = Math.cos( an_desired );
						this._move_dir_y = Math.sin( an_desired );
						this._move_dir_speed_scale =  ( this.hea < this._hmax / 2 ) ? 4 : 2;
						
						this._move_dir_timer = 10 + ( Math.random() * 20 );
					}

					let v = 0.1;
					
					if ( this.incinerator_attack_anim > 0 ) // Slow down the entity during incinerator attack
					v *= ( this.incinerator_attack_anim / 150 );
				
					this.sx += this._move_dir_x * this._move_dir_speed_scale * ( v ) * GSPEED;
					this.sy += this._move_dir_y * this._move_dir_speed_scale * ( v ) * GSPEED;
				}*/
			
				
				if ( this.tilt > Math.PI * 2 * 100 )
				this.tilt -= Math.PI * 2 * 100;
				if ( this._attack_timer <= 0 && this._incinerate_attack_timer > 0 && this.incinerator_attack_anim <= 0 )
				{
					this._attack_timer = this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 3 : 8;

				

					//sdWorld.shuffleArray( targets );
					
					let targets = sdEnemyMech.BossLikeTargetScan( this, sdCouncilIncinerator.attack_range, sdCouncilIncinerator.reusable_vision_blocking_entities_array, sdEnemyMech.reusable_vision_block_ignored_entities_array );

					sdWorld.shuffleArray( targets );
					
					
					for ( let i = 0; i < targets.length; i++ )
					{
						if ( targets[ i ].is( sdTurret ) && this._follow_target !== targets[ i ] )
						{
							if ( targets[ i ].disabled )
								targets.splice( i, 1 ); // Remove disabled turret from array
						}
					}
					
					let shots = ( this._left_attack_timer <= 0 ) + ( this._right_attack_timer <= 0 );

					//if ( this._left_attack_timer <= 0 )
					if ( shots > 0 )
					for ( let i = 0; i < targets.length; i++ )
					{
						if ( Math.random() < 0.1 )
						this._follow_target = targets[ i ];


						if ( this._alert_intensity < 25 )// Delay attack
						break;

						let offset = ( this._left_attack_timer <= 0 ) ? -20 : 20;

						let times = ( this._incinerate_attack_timer > 30 * 5 && Math.random() < 0.1 ) ? ( this.type === sdCouncilIncinerator.TYPE_PLASMA ? 4 : 10 ) : 1;
						
						if ( this.type === sdCouncilIncinerator.TYPE_PLASMA && this.hea > this._hmax * 0.5 )
						times = 1;
					
						let xx = targets[ i ].GetCenterX();
						let yy = targets[ i ].GetCenterY();

						if ( offset < 0 )
						{
							this._left_attack_timer = ( times > 1 ) ? 30 * 4 : 10;
							this.left_attack_anim = this._left_attack_timer;
							
							let dtx = xx - this.x;
							let dty = yy - this.y;
							this.left_attack_an = ( Math.atan2( dty, dtx ) ) * 1000;
						}
						else
						{
							this._right_attack_timer = ( times > 1 ) ? 30 * 4 : 10;
							this.right_attack_anim = this._right_attack_timer;
							
							let dtx = xx - this.x;
							let dty = yy - this.y;
							this.right_attack_an = ( Math.atan2( dty, dtx ) ) * 1000;
						}


						if ( sdWorld.CheckLineOfSight( this.x + offset, this.y, xx, yy, sdCouncilIncinerator.reusable_vision_blocking_entities_array, sdEnemyMech.reusable_vision_block_ignored_entities_array ) ) // Can attack from left side?
						{
							let dx = ( targets[ i ].sx || 0 ) * 4;
							let dy = ( targets[ i ].sy || 0 ) * 4;

							for ( let i2 = 1; i2 <= times; i2++ )
							{
								setTimeout(()=>
								{
									if ( this._is_being_removed || this.hea <= 0 || this._frozen )
									return;
								
								
									let an = Math.atan2( yy - this.y + dy * i2, xx - ( this.x + offset ) + dx * i2 ) + ( Math.random() * 2 - 1 ) * ( i2 - 1 ) * 0.01;

									let bullet_obj = new sdBullet({ x: this.x + offset, y: this.y });
									bullet_obj._owner = this;
									bullet_obj.sx = Math.cos( an );
									bullet_obj.sy = Math.sin( an );
									//bullet_obj.x += bullet_obj.sx * 5;
									//bullet_obj.y += bullet_obj.sy * 5;

									bullet_obj.sx *= 24;
									bullet_obj.sy *= 24;
									
									bullet_obj._damage = 30;
							
									if ( this.type === sdCouncilIncinerator.TYPE_PLASMA )
									{
										bullet_obj.model = 'ball';
										bullet_obj.explosion_radius = 5;
										bullet_obj._no_explosion_smoke = true;
										bullet_obj._damage = 14;
										bullet_obj.sx /= 1.375;
										bullet_obj.sy /= 1.375;
										sdSound.PlaySound({ name:'gun_spark', x:this.x, y:this.y, volume:0.5, pitch: 1.5 });
										
										if ( offset < 0 )
										{
											this.left_attack_anim = 10;
											this.left_attack_an = an * 1000;
										}
										else
										{
											this.right_attack_anim = 10;
											this.right_attack_an = an * 1000;
										}
									}

									bullet_obj.color = 'ffff00';

									sdEntity.AddEntityToEntitiesArray( bullet_obj );


									//sdSound.PlaySound({ name:'gun_rocket', x:this.x, y:this.y, volume:1, pitch:0.5 });
									sdSound.PlaySound({ name:'cube_attack', x:this.x, y:this.y, volume:1, pitch: 1.5 });
								}, times > 1 ? 500 + 100 * i2 : 200 );
							}

							shots--;
							if ( shots <= 0 )
							break;
						}
					}

					if ( targets.length === 0 ) // lower seek rate when no targets around
					this._attack_timer = 25 + Math.random() * 10;
					else
					{
						if ( this._alert_intensity === 0 )
						{
							this._alert_intensity = 0.0001;
							//sdSound.PlaySound({ name:'cube_alert2', pitch: 1, x:this.x, y:this.y, volume:1 });
						}
					}
				}
				else
				{
					this._attack_timer -= GSPEED;
					this._left_attack_timer -= GSPEED;
					this.left_attack_anim -= GSPEED;
					
					this._right_attack_timer -= GSPEED;
					this.right_attack_anim -= GSPEED;
					//if ( this.hea < this._hmax / 2 )
				}
			}

			if ( !sdWorld.is_server || sdWorld.is_singleplayer )
			{
				if ( this.incinerator_attack_anim > 0 )
				{
					let warning = this.incinerator_attack_anim > 30;

					for ( let i = 0; i < ( warning ? 4 : 16 ); i++ )
					{
						let an = Math.random() * Math.PI * 2;
	
						let xx = this.x + Math.cos( an ) * Math.random() * sdCouncilIncinerator.incinerate_attack_range;
						let yy = this.y + Math.sin( an ) * Math.random() * sdCouncilIncinerator.incinerate_attack_range;
	
						let ent;
						if ( warning )
						ent = new sdEffect({ x:xx, y:yy, sy: -1 - Math.random() * 1, scale: 1 + Math.random(), type:sdEffect.TYPE_GLOW_HIT, color:'#666666' });
						else
						ent = new sdEffect({ x:xx, y:yy, sx:( Math.random() * 2 - 1 ) * 1, sy:( Math.random() * 2 - 1 ) * 1, type:sdEffect.TYPE_FIRE });

						sdEntity.AddEntityToEntitiesArray( ent );
					}
				}
			}
		
		
			this.PhysWakeUp();
		}
		
		if ( this._alert_intensity > 0 )
		if ( this._alert_intensity < 45 )
		{
			this._alert_intensity += GSPEED;
		}
			
		this.ApplyVelocityAndCollisions( GSPEED, 0, true );
	}
	
	static IsTargetFriendly( ent ) // It targets players and turrets regardless
	{
		return false;
	}
	
	get title()
	{
		if ( this.type === sdCouncilIncinerator.TYPE_PLASMA )
		return 'Council Liquidator';
	
		return 'Council Incinerator';
	}
	
	DrawHUD( ctx, attached ) // foreground layer
	{
		//if ( this.death_anim === 0 )
		sdEntity.Tooltip( ctx, this.title, 0, -30 );
		
		this.DrawHealthBar( ctx, undefined, 10 );
	}
	Draw( ctx, attached )
	{
	
		let xx = this.hea > 0 ? 4 : 6;
		let yy = this.type === sdCouncilIncinerator.TYPE_INCINERATOR ? 0 : 1;
		ctx.rotate( this.tilt / 100 );
		ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, xx * 48, yy * 48, 48, 48, - 24, - 24, 48, 48);
		
		if ( this.hea > 0 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		{
			ctx.blend_mode = THREE.AdditiveBlending;
			ctx.globalAlpha = Math.sin( ( sdWorld.time % 1000 ) / 1000 * Math.PI );

			ctx.drawImageFilterCache( sdCouncilIncinerator.img_glow, -16 + this.hitbox_x2, -16, 32, 32 );

			ctx.blend_mode = THREE.NormalBlending;
			ctx.globalAlpha = 1;
		}
		
		ctx.rotate( - this.tilt / 100 );
		xx = this.hea > 0 ? 0 : 5;
		ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, xx * 48, yy * 48, 48, 48, - 24, - 24, 48, 48 );
		
		if ( this.hea > 0 && this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		{
			if ( this.left_attack_anim > 0 )
			{
				xx = 1;
				ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, xx * 48, 0, 48, 48, - 24, - 24, 48, 48 );

				if ( !sdWorld.draw_methods_output_ptr ) // Exclude this part from lost appearance
				if ( this.left_attack_anim > 30 * 3 )
				{
					ctx.drawImageFilterCache( sdCouncilIncinerator.img_attack_indicator, -32 + this.hitbox_x1, -32, 64, 64 );
				}
			}
	
			if ( this.right_attack_anim > 0 )
			{
				xx = 2;
				ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, xx * 48, 0, 48, 48, - 24, - 24, 48, 48 );

				if ( !sdWorld.draw_methods_output_ptr ) // Exclude this part from lost appearance
				if ( this.right_attack_anim > 30 * 3 )
				{
					
					ctx.drawImageFilterCache( sdCouncilIncinerator.img_attack_indicator, -32 + this.hitbox_x2, -32, 64, 64 );
				}
			}
		
			if ( this.incinerator_attack_anim > 0 )
			{
				xx = 3;
				ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, xx * 48, 0, 48, 48, - 24, - 24, 48, 48 );
			}
		}
		if ( this.hea > 0 && this.type === sdCouncilIncinerator.TYPE_PLASMA )
		{
			// Left and right plasma guns
			// Left
			if ( !sdWorld.draw_methods_output_ptr ) // Exclude this part from lost appearance
			{
				ctx.save();
				//ctx.scale( 1, 1 );
				ctx.translate( -10, 0 );
				ctx.rotate( this.left_attack_an / 1000 );
				xx = this.left_attack_anim > 0 ? Math.max( 0 , Math.min( 5, 5 - Math.round( this.left_attack_anim / 2 ) ) ) : 0;
				ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, 48 + xx * 16, yy * 48, 16, 48, - 8, - 24, 16, 48 );
				
				if ( this.left_attack_anim > 11 )
				{
					ctx.blend_mode = THREE.AdditiveBlending;
					ctx.globalAlpha = Math.max( 0, Math.min( 1 , this.left_attack_anim / 180 ) );

					ctx.drawImageFilterCache( sdCouncilIncinerator.img_glow, -16, -16, 32, 32 );

					ctx.blend_mode = THREE.NormalBlending;
					ctx.globalAlpha = 1;
				}
				
				ctx.restore();
			}
			// Right
			if ( !sdWorld.draw_methods_output_ptr ) // Exclude this part from lost appearance
			{
				ctx.save();
				//ctx.scale( 1, 1 );
				ctx.translate( 10, 0 );
				ctx.rotate( this.right_attack_an / 1000 );
				xx = this.right_attack_anim > 0 ? Math.max( 0 , Math.min( 5, 5 - Math.round( this.right_attack_anim / 2 ) ) ) : 0;
				ctx.drawImageFilterCache( sdCouncilIncinerator.img_incinerator, 48 + xx * 16, yy * 48, 16, 48, - 8, - 24, 16, 48 );
				
				if ( this.right_attack_anim > 11 )
				{
					ctx.blend_mode = THREE.AdditiveBlending;
					ctx.globalAlpha = Math.max( 0, Math.min( 1 , this.right_attack_anim / 180 ) );

					ctx.drawImageFilterCache( sdCouncilIncinerator.img_glow, -16, -16, 32, 32 );

					ctx.blend_mode = THREE.NormalBlending;
					ctx.globalAlpha = 1;
				}
				
				ctx.restore();
			}
		}

		
		
		ctx.filter = 'none';
		ctx.globalAlpha = 1;
		ctx.sd_filter = null;
	}
	/*onMovementInRange( from_entity )
	{
		//this._last_stand_on = from_entity;
	}*/
	onRemoveAsFakeEntity()
	{
		if ( this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		sdCouncilIncinerator.incinerator_counter--;
		
		if ( this.type === sdCouncilIncinerator.TYPE_PLASMA )
		sdCouncilIncinerator.liquidator_counter--;
	}
	onRemove() // Class-specific, if needed
	{
		//if ( this.type === sdCouncilIncinerator.TYPE_INCINERATOR )
		//sdCouncilIncinerator.incinerator_counter--;
		
		this.onRemoveAsFakeEntity();
		
		if ( this._broken )
		{
			sdWorld.BasicEntityBreakEffect( this, 25, 3, 0.75, 0.75 );
			//sdSound.PlaySound({ name:'crystal', x:this.x, y:this.y, volume:1 });
			let matter_count = this.type === sdCouncilIncinerator.TYPE_PLASMA ? 1280 : 5120;
			sdWorld.DropShards( this.x, this.y, 0, 0, 
				Math.floor( Math.max( 0, 40 / sdWorld.crystal_shard_value * 0.5 ) ),
				matter_count / 40
			);
		}
	}
	MeasureMatterCost()
	{
		return 0; // Hack
	}
}
//sdCouncilIncinerator.init_class();

export default sdCouncilIncinerator;
