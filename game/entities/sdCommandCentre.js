
import sdWorld from '../sdWorld.js';
import sdSound from '../sdSound.js';
import sdEntity from './sdEntity.js';
import sdEffect from './sdEffect.js';
import sdCharacter from './sdCharacter.js';
import sdTask from './sdTask.js';
import sdGun from './sdGun.js';
import sdLongRangeTeleport from './sdLongRangeTeleport.js';
import sdBaseShieldingUnit from './sdBaseShieldingUnit.js';

import sdBeamProjector from './sdBeamProjector.js';

import sdWeather from './sdWeather.js';
import sdPresetEditor from './sdPresetEditor.js';

import sdRenderer from '../client/sdRenderer.js';


class sdCommandCentre extends sdEntity
{
	static init_class()
	{
		sdCommandCentre.img_cc = sdWorld.CreateImageFromFile( 'command_centre' ); // New sprite by Flora
		
		sdCommandCentre.centres = [];
		
		sdCommandCentre.time_to_live_without_matter_keepers_near = 1000 * 60 * 60 * 24; // 24 h
		
		sdWorld.entity_classes[ this.name ] = this; // Register for object spawn
	}
	get hitbox_x1() { return -14; }
	get hitbox_x2() { return 14; }
	get hitbox_y1() { return -15; }
	get hitbox_y2() { return 15; }
	
	get hard_collision()
	{ return true; }
	
	get is_static() // Static world objects like walls, creation and destruction events are handled manually. Do this._update_version++ to update these
	{ return true; }
	
	Damage( dmg, initiator=null )
	{
		if ( !sdWorld.is_server )
		return;
	
		dmg = Math.abs( dmg );
		
		if ( this.hea > 0 )
		{
			if ( dmg = sdBaseShieldingUnit.TestIfDamageShouldPass( this, dmg, initiator ) )
			{
				this.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
		
				this.hea -= dmg;

				this._update_version++;

				if ( this.hea <= 0 )
				{
					for ( var i = 0; i < sdWorld.sockets.length; i++ )
					//if ( sdWorld.sockets[ i ].command_centre === this )
					if ( sdWorld.sockets[ i ].character === this )
					if ( sdWorld.sockets[ i ].character.cc_id === this._net_id )
					sdWorld.sockets[ i ].SDServiceMessage( 'Your Command Centre has been destroyed!' );

					this.remove();
				}
				else
				{
					if ( this._regen_timeout <= 0 )
					{
						for ( var i = 0; i < sdWorld.sockets.length; i++ )
						//if ( sdWorld.sockets[ i ].command_centre === this )
						if ( sdWorld.sockets[ i ].character === this )
						if ( sdWorld.sockets[ i ].character.cc_id === this._net_id )
						sdWorld.sockets[ i ].SDServiceMessage( 'Your Command Centre is under attack!' );
					}
					this._regen_timeout = 30 * 10;
				}
			}
		}
	}
	// Moved to index.js
	/*SyncedToPlayer( character ) // Shortcut for enemies to react to players
	{
		if ( this.self_destruct_on < sdCommandCentre.time_to_live_without_matter_keepers_near - 60 ) // Update once per minute
		if ( character.matter > sdCharacter.matter_required_to_destroy_command_center )
		{
			this.self_destruct_on = sdWorld.time + sdCommandCentre.time_to_live_without_matter_keepers_near;
		}
	}*/
	constructor( params )
	{
		super( params );
		
		this.hmax = 1000;
		this.hea = this.hmax;
		this._regen_timeout = 0;
		
		this.delay = 0;
		//this._update_version++
		
		this.driver0 = null;
		
		this.owner = params.owner || null;
		
		this.nickname = globalThis.sdDictionaryWords ? sdDictionaryWords.GetRandomWord().toUpperCase() : 'UNKNOWN';
        this.nickname_censored = false;
		
		this._shielded = null; // Is this entity protected by a base defense unit?
		
		this._disk_value = -1; // Inserted disk value. Determines task to "authorize"/spawn when disk is inserted into CC.
		this._reject_disk_until = 0;
		this._event_spawn_timer = -1; // Spawn task timer when a disk is inserted.
		this._say_allowed_in = 0;
		this._speak_id = -1; // Required by speak effects // last voice message
		
		//this.signal_strength = 100000000;
		
		//this.self_destruct_on = sdWorld.time + sdCommandCentre.time_to_live_without_matter_keepers_near; // Exists for 24 hours by default
		
		this.pending_team_joins = []; // array of net_ids, similar to how coms work. Owner is able to reject and accept these
		
		//this._armor_protection_level = 0;

		sdCommandCentre.centres.push( this );
	}
	ExtraSerialzableFieldTest( prop )
	{
		return ( prop === '_shielded' );
	}
	IsVehicle()
	{
		return true;
	}
	ObfuscateAnyDriverInformation() // In case if vehicle is supposed to hide drivers completely. Use together with altering GetSnapshot to use GetDriverObfuscatingSnapshot
	{
		return true;
	}
	GetSnapshot( current_frame, save_as_much_as_possible=false, observer_entity=null )
	{
		return this.GetDriverObfuscatingSnapshot( current_frame, save_as_much_as_possible, observer_entity );
	}
	
	GetDriverSlotsCount()
	{
		return 1;
	}
	AddDriver( c, force=false )
	{
		if ( !sdWorld.is_server )
		return;
	
		if ( !this[ 'driver' + 0 ] )
		{
			this[ 'driver' + 0 ] = c;
			
			c.driver_of = this;

			if ( c._socket )
			c._socket.SDServiceMessage( 'Entered command centre - now your messages can be heard at long distances' );

			sdSound.PlaySound({ name:'hover_start', x:this.x, y:this.y, volume:1 });
		}
		else
		{
			if ( c._socket )
			c._socket.SDServiceMessage( 'Command centre is occupied' );
		}
	}
	ExcludeDriver( c, force=false )
	{
		if ( !force )
		if ( !sdWorld.is_server )
		return;

		for ( var i = 0; i < 1; i++ )
		{
			if ( this[ 'driver' + i ] === c )
			{
				this[ 'driver' + i ] = null;
				c.driver_of = null;

				c.x = this.x;
				
				if ( c.CanMoveWithoutOverlap( c.x, this.y + this._hitbox_y1 - c._hitbox_y2, 0 ) )
				c.y = this.y + this._hitbox_y1 - c._hitbox_y2;
				else
				if ( c.CanMoveWithoutOverlap( this.x + this._hitbox_x1 - c._hitbox_x2, c.y, 0 ) )
				c.x = this.x + this._hitbox_x1 - c._hitbox_x2;
				else
				if ( c.CanMoveWithoutOverlap( this.x + this._hitbox_x2 - c._hitbox_x1, c.y, 0 ) )
				c.x = this.x + this._hitbox_x2 - c._hitbox_x1;
				else
				if ( c.CanMoveWithoutOverlap( this.x, c.y + this._hitbox_y2 - c._hitbox_y1, 0 ) )
				c.y = this.y + this._hitbox_y2 - c._hitbox_y1;
		
				c.PhysWakeUp();
				
				if ( c._socket )
				c._socket.SDServiceMessage( 'Leaving command centre' );
		
				return;
			}
		}
		
		if ( c._socket )
		c._socket.SDServiceMessage( 'Error: Attempted leaving command centre in which character is not located.' );
	}
	
	
	onBuilt()
	{
		sdSound.PlaySound({ name:'command_centre', x:this.x, y:this.y, volume:1 });
		
		if ( sdWorld.is_server )
		if ( this.owner )
		{
			this.owner.cc_id = this._net_id;
			this.owner._cc_rank = 0;
		}
	}
	MeasureMatterCost()
	{
		//return 0; // Hack
		
		return this.hmax * sdWorld.damage_to_matter + 200;
	}
	onThink( GSPEED ) // Class-specific, if needed
	{
		//this._armor_protection_level = 0; // Never has protection unless full health reached
			
		if ( this._regen_timeout > 0 )
		this._regen_timeout -= GSPEED;
		else
		{
			if ( this.hea < this.hmax )
			{
				if ( sdWorld.is_server )
				{
					this.hea = Math.min( this.hea + GSPEED, this.hmax );

					//if ( sdWorld.is_server )
					//this.hea = this.hmax; // Hack

					this._update_version++;
				}
			}
			else
			if ( this._disk_value === -1 ) // Only if no task spawn is underway
			this.SetHiberState( sdEntity.HIBERSTATE_HIBERNATED_NO_COLLISION_WAKEUP );
		}
		
		if ( sdWorld.is_server )
		{
			if ( this._disk_value !== -1 )	// Disk inserted?
			{
				if ( this._event_spawn_timer < 0 && this._event_spawn_timer > -30 ) // 0 to -30 are allocated for "acknowledged" message
				{
					// Acknowledgement message
					this._event_spawn_timer = Math.max( -30, this._event_spawn_timer - ( GSPEED * ( 0.1 + 0.5 * Math.random() ) ) )
					if ( this._event_spawn_timer === -30 )
					{
						this._event_spawn_timer = 270 + Math.random() * 210;
						// Mothership task unit (MO-TU) to CC name
						let	potential_dialogue;
						potential_dialogue = sdWorld.AnyOf( [ 
						'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Disk insertion acknowledged, attempting to authorize operation...',
						'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Disk acknowledged, preparing task perimeters...'
							] );
							
						this.Say( potential_dialogue );
					}
				}
				if ( this._event_spawn_timer > 0 )
				{
					this._event_spawn_timer = Math.max( 0, this._event_spawn_timer - GSPEED )
					if ( this._event_spawn_timer === 0 )
					{
						let event_ent = [];
						// Spawn event depending on disk value/type near the CC
						if ( this._disk_value === 0 ) // 0 value = random event disk
						this._disk_value = 1 + Math.floor( ( Math.random() * 0 ) ); // Select random available event
						if ( this._disk_value === 1 && sdBeamProjector.big_projector_counter < 1 ) // Large dark matter beam projector
						{
							/*
								sdWeather.SimpleSpawner({
								count: [ 1, 1 ],
								class: sdBeamProjector,
								params: { type: sdBeamProjector.TYPE_LARGE_PROJECTOR }, // Spawn the big version
								store_ents: event_ent,
								near_entity: this,
								group_radius: 3000,
								min_air_height: -400, // Minimum free space above entity placement location
								aerial: true,
								aerial_radius: 128
							});
							*/
							sdPresetEditor.SpawnPresetInWorld( 'large_beam_projector', { max_distance: 4000, near_entity: this, iterations: 1000, min_air_height: -200 } );
							// min_air_height parameter defines it needs to have enough clear path to the sky so it can progress.
							// force ground so it doesn't spawn like a skybase.
							// Limited iteration counter since we have only 10 seconds to check, and distance has to remain close to the CC
							this._event_spawn_timer -= 31; // Sets it below 30 since it spawns preset, check 10 seconds later if spawn is successful
						}

						if ( this._event_spawn_timer === 0 ) // Not a preset spawn? (and is a SimpleSpawner thing instead?)
						{
							if ( event_ent.length > 0 ) // Successful spawn?
							{
								let	potential_dialogue;
								potential_dialogue = sdWorld.AnyOf( [ 
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Operation authorized, get to it.',
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Perimeters set, location marked. Good luck.',
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Location and objectives established. We\'re counting on you.'
									] );
									
								this.Say( potential_dialogue );
							}
							else
							{
								let	potential_dialogue;
								potential_dialogue = sdWorld.AnyOf( [ 
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Unable to authorize at the moment. Try again.',
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Failed to establish perimeters. Attempt again shortly.',
								'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Authorization failed, please try again.'
									] );
									
								this.Say( potential_dialogue );
								
								
								// Refund the disk
								let disk = new sdGun({ x:this.x, y:this.y + this._hitbox_y1 - 3, class:sdGun.CLASS_CC_DISK });
								
								if ( disk.extra ) // Might not be needed anymore - keep it just in case to prevent crashes
								disk.extra[ 0 ] = this._disk_value;

								sdEntity.AddEntityToEntitiesArray( disk );
								
								sdSound.PlaySound({ name:'reload3', x:this.x, y:this.y, volume:0.25, pitch:5 });
							}
							this._reject_disk_until = sdWorld.time + 10000;
							this._disk_value = -1;
							this._event_spawn_timer = -1;
							this._update_version++;
						}
					}
				}
				if ( this._event_spawn_timer < -30 ) // Spawn checks for preset editor stuff
				{
					this._event_spawn_timer = Math.max( -330, this._event_spawn_timer - GSPEED ) // Go for -330, so 10 seconds
					if ( this._event_spawn_timer === -330 )
					{
						// For presets, unforutnuately we have to check manually per event type.
						let spawned_event = false;
						if ( this._disk_value === 1 && sdBeamProjector.big_projector_counter > 0 ) // 1 large beam projector allowed per map, so this confirms the spawn
						spawned_event = true;
						
						if ( spawned_event )
						{
							let	potential_dialogue;
							potential_dialogue = sdWorld.AnyOf( [ 
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Operation authorized, get to it.',
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Perimeters set, location marked. Good luck.',
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Location and objectives established. We\'re counting on you.'
								] );
								
							this.Say( potential_dialogue );
						}
						else
						{
							let	potential_dialogue;
							potential_dialogue = sdWorld.AnyOf( [ 
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Unable to authorize at the moment. Try again.',
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Failed to establish perimeters. Attempt again shortly.',
							'MO-TU-'+ ~~( 1 + Math.random() * 98 ) + ' to CC-' + this.nickname +'. Authorization failed, please try again.'
								] );
								
							this.Say( potential_dialogue );
							
							
							// Refund the disk
							let disk = new sdGun({ x:this.x, y:this.y + this._hitbox_y1 - 3, class:sdGun.CLASS_CC_DISK });
							
							if ( disk.extra ) // Might not be needed anymore - keep it just in case to prevent crashes
							disk.extra[ 0 ] = this._disk_value;

							sdEntity.AddEntityToEntitiesArray( disk );
							
							sdSound.PlaySound({ name:'reload3', x:this.x, y:this.y, volume:0.25, pitch:5 });
						}
						this._reject_disk_until = sdWorld.time + 10000;
						this._disk_value = -1;
						this._event_spawn_timer = -1;
						this._update_version++;
					}
				}
			}
		}
	}
	Say( t, force_say=true )
	{
		// For disk insertion acknowledgement.
		//if ( ( this.state_hp === 0 && this.sentence_to_speak.length === 0 ) || force_say )
		{
			
			let params = { 
				x:this.x, 
				y:this.y - 20, 
				type:sdEffect.TYPE_CHAT, 
				attachment:this, 
				attachment_x: 0,
				attachment_y: -20,
				text:t,
				text_censored: 0,
				voice: { 
				 wordgap: 0,
				 pitch: 10,
				 speed: 150,
				 variant: 'klatt3',
				 voice: 'en'
				}
			};
			
			if ( sdWorld.is_server )
			{
				if ( sdWorld.time > this._say_allowed_in )
				{
					this._say_allowed_in = sdWorld.time + t.length * 50;
					sdWorld.SendEffect( params );
				}
			}
		}
	}
	get title()
	{
		return 'Command Centre';
	}
	onMovementInRange( from_entity )
	{
		if ( !sdWorld.is_server )
		return;
		// CC disks are inserted into CC, then CC checks "task authorization"
		if ( from_entity.is ( sdGun ) && this._disk_value === -1 && sdWorld.time > this._reject_disk_until )
		{
			if ( from_entity.class === sdGun.CLASS_CC_DISK )
			{
				this._disk_value = from_entity.extra[ 0 ] || 0;
				from_entity.remove();
				this.SetHiberState( sdEntity.HIBERSTATE_ACTIVE ); // For spawn logic to work properly
				sdSound.PlaySound({ name:'reload3', x:this.x, y:this.y, volume:0.25, pitch:5 });
				
				//console.log( this._disk_value );
				this._update_version++;
				
			}
		}
	}
	get description()
	{
		//return 'Allows you to disable friendly fire with your friends as well as request tasks from Mothership.';
		return 'Allows you to disable friendly fire with your friends as well as send messages that can be heard anywhere.';
	}
	Draw( ctx, attached )
	{
		if ( sdShop.isDrawing )
		ctx.scale( 0.5,0.5 );
	
		ctx.drawImageFilterCache( sdCommandCentre.img_cc, -32, -16 - 32, 64,64 );
	}
	DrawHUD( ctx, attached ) // foreground layer
	{
        let t = this.nickname;
		
        if ( sdWorld.client_side_censorship && this.nickname_censored )
        t = sdWorld.CensoredText( t );

		sdEntity.TooltipUntranslated( ctx, T( this.title ) + ' (CC-'+t+')', 0, -8 - 6 );
		
		this.BasicVehicleTooltip( ctx, 0 - 6 );
		
		/*if ( this.self_destruct_on > sdWorld.time + sdCommandCentre.time_to_live_without_matter_keepers_near - 10 * 1000 )
		sdEntity.Tooltip( ctx, 'No expiration', 0, -3, '#66ff66' );
		else
		sdEntity.Tooltip( ctx, Math.ceil( ( this.self_destruct_on - sdWorld.time ) / ( 1000 * 60 * 60 ) ) + ' hours left', 0, -3, '#ffff66' );
		*/
		let w = 40;
	
		ctx.fillStyle = '#000000';
		ctx.fillRect( 0 - w / 2, 0 - 26, w, 3 );

		ctx.fillStyle = '#FF0000';
		ctx.fillRect( 1 - w / 2, 1 - 26, ( w - 2 ) * Math.max( 0, this.hea / this.hmax ), 1 );
	}
	
	onRemove() // Class-specific, if needed
	{
		this.onRemoveAsFakeEntity();
	}
	onRemoveAsFakeEntity()
	{
		var i = sdCommandCentre.centres.indexOf( this );
		if ( i !== -1 )
		sdCommandCentre.centres.splice( i, 1 );
	
		for ( var i = 0; i < sdCharacter.characters.length; i++ )
		if ( sdCharacter.characters[ i ].cc_id === this._net_id )
		this.KickNetID( sdCharacter.characters[ i ]._net_id, true );
		
		if ( !sdWorld.is_server )
		if ( this._net_id !== undefined ) // Was ever synced rather than just temporarily object for shop
		if ( this._broken )
		{
			sdSound.PlaySound({ name:'blockB4', 
				x:this.x + 32 / 2, 
				y:this.y + 32 / 2, 
				volume:( 32 / 32 ) * ( 16 / 32 ), 
				pitch: ( this.material === sdCommandCentre.MATERIAL_WALL ) ? 1 : 1.5,
				_server_allowed:true });
			
			let x,y,a,s;
			let step_size = 4;
			for ( x = step_size / 2; x < 32; x += step_size )
			for ( y = step_size / 2 - 32; y < 32; y += step_size )
			{
				a = Math.random() * 2 * Math.PI;
				s = Math.random() * 4;
				let ent = new sdEffect({ x: this.x + x - 16, y: this.y + y - 16, type:sdEffect.TYPE_ROCK, sx: Math.sin(a)*s, sy: Math.cos(a)*s });
				sdEntity.AddEntityToEntitiesArray( ent );
			}
		}
	}
	
	
	KickNetID( net_id, allow_owner_kick=false )
	{
		//if ( this.owner || allow_owner_kick )
		{
			if ( allow_owner_kick || !this.owner || net_id !== this.owner._net_id )
			{
				let ent = sdEntity.entities_by_net_id_cache_map.get( net_id );
				
				if ( ent )
				if ( ent.cc_id === this._net_id )
				{
					ent.cc_id = 0;
					
					if ( this.owner === ent )
					{
						this.owner = null;
						this._update_version++;
					}

					if ( ent._socket )
					{
						if ( this.owner )
						{
							if ( this._is_being_removed )
							ent._socket.SDServiceMessage( 'You have been excluded from {1}\'s team (Command Centre has been destroyed)', [ this.owner.title ] );
							else
							ent._socket.SDServiceMessage( 'You have been excluded from {1}\'s team', [ this.owner.title ] );
						}
						else
						ent._socket.SDServiceMessage( 'You have been excluded from team (team has no owner)' );
					}
				}
			}
			//else
			//debugger;
		}
	}
	
	ExecuteContextCommand( command_name, parameters_array, executer_character, executer_socket ) // New way of right click execution. command_name and parameters_array can be anything! Pay attention to typeof checks to avoid cheating & hacking here. Check if current entity still exists as well (this._is_being_removed). executer_character can be null, socket can't be null
	{
		if ( !this._is_being_removed )
		if ( this.hea > 0 )
		if ( executer_character )
		if ( executer_character.hea > 0 )
		if ( this.inRealDist2DToEntity_Boolean( executer_character, 32 ) )
		{
			/*if ( command_name === 'REQUEST_TASK' )
			{
				this.GivePlayerTask( executer_character );
			}
			else*/
            if ( command_name === 'RENAME' )
            if ( parameters_array )
            if ( typeof parameters_array[ 0 ] === 'string' )
            {
                if ( parameters_array[ 0 ].length < 32 )
                {
                    this.nickname = parameters_array[ 0 ].toUpperCase();
                    this.nickname_censored = sdModeration.IsPhraseBad( parameters_array[ 0 ], executer_socket );
                    this._update_version++;
					return;
                }
                else
                executer_socket.SDServiceMessage( 'Name is too long' );
            }

			if ( this.owner === executer_character )
			{
				const AcceptNetID = ( net_id )=>
				{
					let ent = sdEntity.entities_by_net_id_cache_map.get( net_id );
					
					if ( ent )
					{
						ent.cc_id = this._net_id;
						ent._cc_rank = 1;

						if ( ent._socket )
						ent._socket.SDServiceMessage( 'You have been accepted to {1}\'s team!', [ executer_character.title ] );
					}
				};
				const RejectNetID = ( net_id )=>
				{
					let ent = sdEntity.entities_by_net_id_cache_map.get( net_id );
					
					if ( ent )
					{
						//ent.cc_id = this._net_id;

						if ( ent._socket )
						ent._socket.SDServiceMessage( 'You have been rejected from joining {1}\'s team', [ executer_character.title ] );
					}
				};
				
				if ( command_name === 'ACCEPT_ALL' )
				{
					for ( var i = 0; i < this.pending_team_joins.length; i++ )
					AcceptNetID( this.pending_team_joins[ i ] );
					this.pending_team_joins.length = 0;
					
					executer_socket.SDServiceMessage( 'All requests were accepted' );
					
					this._update_version++;
				}
				else
				if ( command_name === 'REJECT_ALL' )
				{
					for ( var i = 0; i < this.pending_team_joins.length; i++ )
					RejectNetID( this.pending_team_joins[ i ] );
					this.pending_team_joins.length = 0;
					
					executer_socket.SDServiceMessage( 'All requests were rejected' );
					
					this._update_version++;
				}
				else
				if ( command_name === 'KICK_ALL' )
				{
					for ( var i = 0; i < sdCharacter.characters.length; i++ )
					if ( sdCharacter.characters[ i ].cc_id === this._net_id )
					this.KickNetID( sdCharacter.characters[ i ]._net_id, false );
			
					executer_socket.SDServiceMessage( 'Everyone was kicked' );
					
					this._update_version++;
				}
				else
				if ( command_name === 'ACCEPT' )
				{
					var id = this.pending_team_joins.indexOf( parameters_array[ 0 ] );
					if ( id !== -1 )
					{
						if ( !sdEntity.entities_by_net_id_cache_map.has( parameters_array[ 0 ] ) )
						{
							executer_socket.SDServiceMessage( 'Looks like player no longer exists' );
						}
						else
						{
							AcceptNetID( parameters_array[ 0 ] );
							executer_socket.SDServiceMessage( '{1} has been accepted', [ sdEntity.entities_by_net_id_cache_map.get( parameters_array[ 0 ] ).title ] );
						}
						
						this.pending_team_joins.splice( id, 1 );
							
						this._update_version++;
					}
					else
					executer_socket.SDServiceMessage( 'Could not find user in list' );
				}
				else
				if ( command_name === 'REJECT' )
				{
					var id = this.pending_team_joins.indexOf( parameters_array[ 0 ] );
					if ( id !== -1 )
					{
						if ( !sdEntity.entities_by_net_id_cache_map.has( parameters_array[ 0 ] ) )
						{
							executer_socket.SDServiceMessage( 'Looks like player no longer exists' );
						}
						else
						{
							RejectNetID( parameters_array[ 0 ] );
							executer_socket.SDServiceMessage( '{1} has been rejected', [ sdEntity.entities_by_net_id_cache_map.get( parameters_array[ 0 ] ).title ] );
						}
						this.pending_team_joins.splice( id, 1 );
					
						this._update_version++;
					}
					else
					executer_socket.SDServiceMessage( 'Could not find user in list' );
				}
				else
				executer_socket.SDServiceMessage( 'Command is not allowed' );
			}
			else
			{
				if ( command_name === 'REQUEST' )
				{
					if ( !this.owner || this.owner._is_being_removed )
					{
						executer_socket.SDServiceMessage( 'This Command Centre no longer has owner - there is nobody to review team join requests' );
					}
					else
					{
						if ( this.pending_team_joins.length > 8 )
						{
							executer_socket.SDServiceMessage( 'Too many team join requests - wait until Command Centre owner reviews them' );
						}
						else
						if ( this.pending_team_joins.indexOf( executer_character._net_id ) !== -1 )
						{
							executer_socket.SDServiceMessage( 'Team join request already sent' );
						}
						else
						{
							this.pending_team_joins.push( executer_character._net_id );
							executer_socket.SDServiceMessage( 'Team join request sent' );
					
							this._update_version++;
						}
					}
				}
                    /*
				else
				if ( command_name === 'REQUEST_TASK' )
				{
					//let lrtp_near = this.GetComWiredCache( null, sdLongRangeTeleport );
					//if ( lrtp_near )
					this.GivePlayerTask( executer_character );
					//else
					//executer_socket.SDServiceMessage( 'You need to connect a long range teleporter to command centre!' );
				}*/
				else
				executer_socket.SDServiceMessage( 'Command is not allowed' ); // For some reason it displays when you request tasks
			}
		}
	}
	PopulateContextOptions( executer_character ) // This method only executed on client-side and should tell game what should be sent to server + show some captions. Use sdWorld.my_entity to reference current player
	{
		if ( !this._is_being_removed )
		if ( this.hea > 0 )
		if ( executer_character )
		if ( executer_character.hea > 0 )
		//if ( sdWorld.inDist2D_Boolean( this.x, this.y, executer_character.x, executer_character.y, 32 ) )
		if ( this.inRealDist2DToEntity_Boolean( executer_character, 64 ) )
		if ( executer_character.canSeeForUse( this ) )
		{
            this.AddPromptContextOption( 'Set command center ID', 'RENAME', [ undefined ], 'Enter new ID', '', 32 );

			if ( this.owner === executer_character )
			{
				this.AddContextOption( 'Accept everyone', 'ACCEPT_ALL', [ ] );
				this.AddContextOption( 'Reject everyone', 'REJECT_ALL', [ ] );
				this.AddContextOption( 'Kick everyone from team', 'KICK_ALL', [ ] );
					
				for ( var i = 0; i < this.pending_team_joins.length; i++ )
				{
					this.AddContextOption( 'Accept ' + sdEntity.GuessEntityName( this.pending_team_joins[ i ] ), 'ACCEPT', [ this.pending_team_joins[ i ] ] );
					this.AddContextOption( 'Reject ' + sdEntity.GuessEntityName( this.pending_team_joins[ i ] ), 'REJECT', [ this.pending_team_joins[ i ] ] );
				}
			}
			else
			{
				this.AddContextOption( 'Request team join', 'REQUEST', [] );
			}
			//if ( executer_character.cc_id === this._net_id )
			//this.AddContextOption( 'Request tasks', 'REQUEST_TASK', [] );
		}
	}
}
//sdCommandCentre.init_class();

export default sdCommandCentre;
