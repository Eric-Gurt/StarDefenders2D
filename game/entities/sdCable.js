/*

	- Matter cables
	- Air cables (0-oxygen planets)
	- Something else cables




*/
import sdWorld from '../sdWorld.js';
import sdEntity from './sdEntity.js';
import sdCharacter from './sdCharacter.js';
import sdGun from './sdGun.js';
import sdArea from './sdArea.js';
import sdPlayerDrone from './sdPlayerDrone.js';
import sdBaseShieldingUnit from './sdBaseShieldingUnit.js';
import sdBlock from './sdBlock.js';
import sdJunk from './sdJunk.js';


import sdRenderer from '../client/sdRenderer.js';


class sdCable extends sdEntity
{
	static init_class()
	{
		sdCable.max_distance = 256; // 200
		/*
		sdCable.colors = [ // color, opacity, width
			'#000000', 0.5, 0.25, // any
			'#000000', 0.8, 0.5, // matter
			'#00ff00', 0.4, 0.7, // wireless
			'#161617', 0.8, 1, // liquid, dark
			'#752e2e', 1, 0.5, // io1, red
			'#497d49', 1, 0.5, // io2, green
			'#4a5768', 1, 0.5 // io3, blue
		];*/
		sdCable.type_properties = [];
		
		sdCable.type_properties[ sdCable.TYPE_ANY = 0 ] = null; // Any type will list all connected entities
		
		sdCable.type_properties[ sdCable.TYPE_MATTER = 1 ] = {
			color: '#000000', 
			opacity: 0.8, 
			width: 0.5,
			max_distance: 256
		};
		
		sdCable.type_properties[ sdCable.TYPE_WIRELESS = 2 ] = {
			color: '#00ff00', 
			opacity: 0.4, 
			width: 0.7,
			max_distance: 2000,
			
			by_node_variation:
			[
				'#00ff00',
				'#ff0000',
				'#0000ff',
				'#ffffff',
				'#00ffff',
				'#ffff00'
			]
		};
		
		sdCable.type_properties[ sdCable.TYPE_LIQUID = 3 ] = {
			color: '#161617', 
			opacity: 0.8, 
			width: 1,
			max_distance: 256
		};
		
		sdCable.TYPE_LAST = sdCable.type_properties.length;
		
		sdCable.attacheable_entities = [
			'sdMatterContainer',
			'sdMatterAmplifier',
			'sdDoor',
			'sdTurret',
			'sdCom',
			'sdRescueTeleport',
			'sdCharacter',
			'sdAntigravity',
			'sdHover',
			'sdTeleport',
			'sdUpgradeStation',
			'sdCrystalCombiner',
			'sdNode',
			'sdPlayerDrone',
			'sdSunPanel',
			'sdCommandCentre',
			'sdLongRangeTeleport',
			'sdBaseShieldingUnit',
			'sdJunk',
			'sdCube',
			'sdCamera',
			'sdBotFactory',
			'sdBotCharger',
			'sdButton',
			'sdStorageTank',
			'sdEssenceExtractor',
			'sdSteeringWheel',
			'sdManualTurret',
			'sdWeaponMerger',
			'sdLiquidAbsorber',
			'sdStorage',
			'sdSampleBuilder',
			'sdWorkbench',
			'sdMothershipContainer',
			'sdConveyor',
            'sdCraftingBench',
			'sdMatterMatrix'
		];
		
		sdCable.empty_array = [];
		Object.freeze( sdCable.empty_array );
		
		// Override protection
		sdCable.one_cable_entities = [
			'sdDoor',
			'sdTurret',
			'sdTeleport',
			'sdManualTurret',
			'sdSampleBuilder'
		];
		// Flow ranks
		/*sdCable.hungry_entities = new Set([
			sdTurret,
			sdRescueTeleport,
			sdCharacter,
			sdHover,
			sdTeleport,
			sdUpgradeStation
		]);*/
		
		sdCable.cables_per_entity = new WeakMap();
		//sdCable.connected_entities_per_entity = new WeakMap(); // entity => array of entities
		sdCable.connected_entities_per_entity = new Map(); // entity => array of entities // Maps are faster?
		
		sdCable.counter = 0; // For client to minimize point count in case of spam
		
		//sdCable.cables = new Set(); // Just all existing cables
		sdCable.cables = [];
		sdCable.cable_think_offset = 0;
		
		// Turning these getters/setters into enumerable ones
		Object.defineProperty( sdCable.prototype, 'p', { enumerable: true });
		Object.defineProperty( sdCable.prototype, 'c', { enumerable: true });

		sdWorld.entity_classes[ this.name ] = this; // Register for object spawn
	}
	get hitbox_x1() { return this.p && this.c ? Math.min( this.p.x + this.d[ 0 ], this.c.x + this.d[ 2 ] ) - this.x - 4 : -4; }
	get hitbox_x2() { return this.p && this.c ? Math.max( this.p.x + this.d[ 0 ], this.c.x + this.d[ 2 ] ) - this.x + 4 : 4; }
	get hitbox_y1() { return this.p && this.c ? Math.min( this.p.y + this.d[ 1 ], this.c.y + this.d[ 3 ] ) - this.y - 4 : -4; }
	get hitbox_y2() { return this.p && this.c ? Math.max( this.p.y + this.d[ 1 ], this.c.y + this.d[ 3 ] ) - this.y + 4 : 4; }
	
	IsBGEntity() // 3 = cables
	{ return 3; }
	
	ObjectOffset3D( layer ) // Layer values: -1 for BG, 0 for normal, 1 for FG. Returns [ x, y, z ] offset or null
	{ 
		return [ 0, 0, -64 ];
	}
	
	DrawIn3D()
	{ return FakeCanvasContext.DRAW_IN_3D_FLAT; }
	
	get hard_collision()
	{ return false; }
	
	get is_static() // Static world objects like walls, creation and destruction events are handled manually. Do this._update_version++ to update these
	{ return true; }
	
	/*Damage( dmg, initiator=null )
	{
		if ( !sdWorld.is_server )
		return;
		
		this.remove();
	}*/
	constructor( params )
	{
		super( params );
		
		this.t = ( params.type === undefined ) ? sdCable.TYPE_MATTER : params.type; // type
		
		//this._debug_enforced = false;
		
		/*this.p = null;
		this.c = null;
		
		if ( params.parent )
		this.SetParent( params.parent );
		
		if ( params.child )
		this.SetChild( params.child );*/
		
		this.d = params.offsets || [ 0,0, 0,0 ]; // Raw data in format: [ relative to parent x, relative to parent y, relative to child x, relative to child y ]
		
		this._points = null;
		
		if ( sdWorld.is_server && !sdWorld.is_singleplayer )
		{
			//this.SetHiberState( sdEntity.HIBERSTATE_HIBERNATED_NO_COLLISION_WAKEUP, false ); // 2nd parameter is important as it will prevent temporary entities from reacting to world entities around it (which can happen for example during item price measure - something like sdBlock can kill player-initiator and cause server crash)
		}
		else
		{
			this._points = [ { x:0, y:0, sx:0, sy:0, cache:{x:0,y:0,exists:false} }, { x:0, y:0, sx:0, sy:0, cache:{x:0,y:0,exists:false} } ]; // Non-relative positions
			
			sdCable.counter++;
		}
		
		this.SetMethod( 'Wakeup', this.Wakeup );
		
		this._p = null;
		this._c = null;
		
		this._shielded = null; // Is this entity protected by a base defense unit?
		
		this.v = 0; // Node's variation for wireless cables
		
		Object.defineProperty( this, '_p', { enumerable: false });
		Object.defineProperty( this, '_c', { enumerable: false });
		
		this.p = params.parent || null; // parent entity
		this.c = params.child || null; // child entity
		
		//sdCable.cables.add( this );
		sdCable.cables.push( this );
	}
	
	getRequiredEntities( observer_character ) // Some static entities like sdCable do require connected entities to be synced or else pointers will never be resolved due to partial sync
	{
		if ( this.p && this.c && !this.p._is_being_removed && !this.c._is_being_removed )
		return [ this.p, this.c ]; 
		
		return [];
	}
	
	MeasureMatterCost()
	{
		return 5;
	}
	//RequireSpawnAlign() 
	//{ return true; }
	
	//get spawn_align_x(){ return 8; };
	//get spawn_align_y(){ return 8; };
	
	static AllowedCableInteraction( initiator = null, target_entity = null )
	{
		if ( !initiator || !target_entity )
		return false;
		
		if ( target_entity._shielded )
		{
			// If target entity is protected by BSU, allow cable changes only by players subscribed to nodes connected to BSU.
			let subbed_players = target_entity._shielded.GetSubscribedPlayers();
			if ( subbed_players !== null ) // null is given when 0 com nodes exist
			{
				//console.log( subbed_players );
				if ( subbed_players.indexOf( 'sdCharacter' ) !== -1 || subbed_players.indexOf( '*' ) !== -1 ) // Subbed all players/everything?
				{
					return true;
				}
				else
				{
					if ( subbed_players.indexOf( initiator ) === -1 )
					return false;
				}
			}
		}
		
		return true;
	}
	
	Wakeup()
	{
		// Will cause cable to be removed if connected entities are removed or moved too far from each other
		if ( !this._is_being_removed )
		this.SetHiberState( sdEntity.HIBERSTATE_ACTIVE, false );
	}
    static CableProjectileLogic( bullet, target_entity ) // Can be easily used by multiple entities using this way
    {
        // Someone fired cable tool and then dropped it onto weaponbench?
        if ( !bullet._owner || bullet._owner._is_being_removed )
        return;

        const is_player = bullet._owner.IsPlayerClass();

        // Resolved through the registry rather than imported directly: sdCom.js imports sdCable.js,
        // and sdTurret.js imports sdCom.js, so a direct `import sdTurret` here would create a real
        // circular import chain (sdCable -> sdTurret -> sdCom -> sdCable). This also replaces the
        // slow globalThis fallback getter (stack-trace capture + rate-limited warning on every single
        // cable-bullet hit) that bare sdTurret/sdNode references below were silently falling through
        // to - same registry-lookup pattern already used elsewhere in this file (see sdSteeringWheel).
        const sdTurret = sdWorld.entity_classes.sdTurret;
        const sdNode = sdWorld.entity_classes.sdNode;

        if ( bullet._owner._current_built_entity )
        if ( !bullet._owner._current_built_entity.is( sdCable ) )
        bullet._owner._current_built_entity = null;
			
        if ( sdCable.attacheable_entities.indexOf( target_entity.GetClass() ) !== -1 )
        {
            if ( target_entity._shielded && !target_entity._shielded._is_being_removed && target_entity._shielded.protect_cables )
            {
                if ( is_player )
                bullet._owner.Say( 'Protected by the base shielding unit' );
            }
            else
			if ( target_entity._shielded && !target_entity._shielded._is_being_removed && !sdCable.AllowedCableInteraction( bullet._owner, target_entity ) )
            {
                if ( is_player )
                bullet._owner.Say( 'A communication node prevents me. Did I forget to subscribe to a communication node somewhere?' );
            }
			else
            if ( sdCable.one_cable_entities.indexOf( target_entity.GetClass() ) !== -1 && !( target_entity.is( sdTurret ) && target_entity.kind === sdTurret.KIND_AUTO_CABLE ) && sdCable.GetConnectedEntities( target_entity, sdCable.TYPE_ANY ).length > 0 )
            {
                //bullet._owner.Say( ( target_entity.title || target_entity.GetClass() ) + ' has only one socket' );
                if ( is_player )
                bullet._owner.Say( 'There is only one socket' );
            }
            else
            {
                if ( bullet._owner._current_built_entity && !bullet._owner._current_built_entity._is_being_removed )
                {
                    if ( sdCable.one_cable_entities.indexOf( bullet._owner._current_built_entity.p.GetClass() ) !== -1 && sdCable.one_cable_entities.indexOf( target_entity.GetClass() ) !== -1 )
                    {
                        if ( is_player )
                        bullet._owner.Say( 'It seems pointless to connect devices when both have just one socket' );
                    }
                    else
                    if ( sdCable.GetConnectedEntities( target_entity ).indexOf( bullet._owner._current_built_entity.p ) !== -1 )
                    {
                        if ( is_player )
                        bullet._owner.Say( ( bullet._owner._current_built_entity.p.title || bullet._owner._current_built_entity.p.GetClass() ) + ' and ' + 
                                ( target_entity.title || target_entity.GetClass() ) + ' are already connected' );
                    }
                    else
                    if ( target_entity === bullet._owner._current_built_entity.p )
                    {
                        //bullet._owner.Say( 'Connecting cable end to same ' + ( target_entity.title || target_entity.GetClass() ) + ' does not make sense' );
                        if ( is_player )
                        bullet._owner.Say( 'Connecting cable to same thing does not make sense' );
                    }
					else
                    {
						let allow_cabling = true; // Hopefully this also allows future additional cabling conditions to work normally
						if ( sdWorld.server_config.max_cabled_base_shielding_units > 0 ) // Is the maximum count of "cabled together" BSUs set in the server? (Default config value is -1)
						{
							/* Check how many BSUs are connected on each side.
								Needs to be done in a way that it checks the following:
								- Connected BSUs to our target
								- Connected BSUs from our parent
								- Also check target/parent (add them first to the array if they are BSUs too)
								- Must not allow duplicate values
							*/
							// Not entirely sure how the function works. I assume it returns cabled objects but not the object itself we check from? - Booraz
							let bsus = target_entity.FindObjectsInACableNetwork( null, sdBaseShieldingUnit ); // Function returns arrays ( [] )
							let other_bsus = bullet._owner._current_built_entity.p.FindObjectsInACableNetwork( null, sdBaseShieldingUnit );
							
							let total_bsus = []; // All BSUs that are not duplicate go here. We also add target_entity and cable's parent if they are BSUs first.
							
							if ( target_entity.is( sdBaseShieldingUnit ) ) // Push target if it's a BSU
							total_bsus.push( target_entity );
							if ( bullet._owner._current_built_entity.p.is( sdBaseShieldingUnit ) ) // Push cable parent if it's a BSU
							total_bsus.push( bullet._owner._current_built_entity.p );
							//console.log( "Target BSU count:" + bsus.length );
							//console.log( "Cable parent BSU count:" + other_bsus.length );
							for ( let i = 0; i < bsus.length; i++ ) // Loop through first array
							{
								let bsu = bsus[ i ];
								if ( total_bsus.indexOf( bsu ) === -1 ) // Not in array already?
								total_bsus.push( bsu ); // Add it
							}
							for ( let i = 0; i < other_bsus.length; i++ ) // Loop through second array
							{
								let bsu = other_bsus[ i ];
								if ( total_bsus.indexOf( bsu ) === -1 ) // Not in array already?
								total_bsus.push( bsu ); // Add it
							}
							//console.log( "Total BSU count:" + total_bsus.length );
							if ( ( total_bsus.length ) > sdWorld.server_config.max_cabled_base_shielding_units ) // Is crossing the maximum allowed BSU connection?
							{
								allow_cabling = false; // Disallow cabling
								if ( is_player )
								bullet._owner.Say( 'I cannot connect more base shielding units together' );
							}
						}
						if ( allow_cabling )
						{
							//bullet._owner._current_built_entity.SetChild( target_entity );
							bullet._owner._current_built_entity.c = target_entity;
							if ( target_entity.is( sdNode ) )
							{
								bullet._owner._current_built_entity.d[ 2 ] = 0;
								bullet._owner._current_built_entity.d[ 3 ] = 0;
								}
							else
							{
								bullet._owner._current_built_entity.d[ 2 ] = bullet.x - target_entity.x;
								bullet._owner._current_built_entity.d[ 3 ] = bullet.y - target_entity.y;
							}

							//bullet._owner.Say( 'End connected to ' + ( target_entity.title || target_entity.GetClass() ) );
								
							if ( bullet._owner._current_built_entity.t === sdCable.TYPE_WIRELESS )
							{
								if ( target_entity.is( sdNode ) && target_entity.type === sdNode.TYPE_SIGNAL_WIRELESS )
								{
									target_entity.variation = bullet._owner._current_built_entity.v;
									target_entity._update_version++;
								}
								else
								{
									bullet._owner._current_built_entity.t = sdCable.TYPE_MATTER;
								}
							}
							
							bullet._owner._current_built_entity._update_version++;

							bullet._owner._current_built_entity = null;
						}
                    }
                }
                else
                {
                    let ent = new sdCable({ 
                        x: bullet.x, 
                        y: bullet.y, 
                        parent: target_entity,
                        child: bullet._owner,
                        offsets: target_entity.is( sdNode ) ? [ 0,0, 0,0 ] : [ bullet.x - target_entity.x, bullet.y - target_entity.y, 0,0 ],
                        type: ( target_entity._liquid?.max || target_entity.liquid?.max ) > 0 ? sdCable.TYPE_LIQUID : sdCable.TYPE_MATTER
                    });
						
                    if ( target_entity.is( sdNode ) && target_entity.type === sdNode.TYPE_SIGNAL_WIRELESS )
                    {
                        ent.t = sdCable.TYPE_WIRELESS; // Type
                        ent.v = target_entity.variation;
                    }
					
                    bullet._owner._current_built_entity = ent;
                    if ( bullet._owner.is( sdTurret ) && bullet._owner.kind === sdTurret.KIND_AUTO_CABLE )
                    bullet._owner._built_cables.push( ent );
                    //bullet._owner.Say( 'Start connected to ' + ( target_entity.title || target_entity.GetClass() ) );

                    sdEntity.AddEntityToEntitiesArray( ent );
                }
            }
				
            // Allow connection to sdJunk barrels/containers and insta-repair them as they will likely start losing health
            if ( target_entity.is( sdJunk ) )
            if ( target_entity.hea > target_entity.hmax - 5 )
				target_entity.hea = target_entity.hmax;
			else
			if ( bullet._owner._current_built_entity && bullet._owner._current_built_entity.p && bullet._owner._current_built_entity.p.is( sdWorld.entity_classes.sdSteeringWheel ) && bullet._owner._current_built_entity.p.type === sdWorld.entity_classes.sdSteeringWheel.TYPE_ELEVATOR_MOTOR )
			{
				bullet._owner._current_built_entity.p.ToggleSingleScanItem( target_entity, bullet._owner );
			}
			else
			{
                if ( is_player )
				bullet._owner.Say( 'Cable can not be attached there' );
				//bullet._owner.Say( 'Cable can not be attached to ' + ( target_entity.title || target_entity.GetClass() ) );
			}
        }
    }
	static AddCableForEntity( e, cable )
	{
		let set = sdCable.cables_per_entity.get( e );
			
		if ( !set )
		{
			set = new Set();
			
			let arr = [];
			for ( let i = 0; i < sdCable.TYPE_LAST; i++ )
			arr[ i ] = [];
			
			sdCable.cables_per_entity.set( e, set );
			sdCable.connected_entities_per_entity.set( e, arr ); // Array of connection types
		}
		
		if ( !set.has( cable ) )
		{
			set.add( cable );
			
			if ( !e._is_being_removed )
			e.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
		}
		
		if ( !e._is_being_removed )
		{
			e._connected_ents = null; // Update cache instantly
			
			e.FindObjectsInACableNetwork( sdEntity.CableCacheFlushMethod );
		}
	}
	static RemoveCableFromEntity( e, cable )
	{
		let set = sdCable.cables_per_entity.get( e );
		
		if ( set )
		{
			set.delete( cable );
			
			if ( !e._is_being_removed )
			{
				e.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
				e._connected_ents = null; // Update cache instantly
			
				e.FindObjectsInACableNetwork( sdEntity.CableCacheFlushMethod );
			}
			
			if ( set.size === 0 )
			{
				sdCable.cables_per_entity.delete( e );
				sdCable.connected_entities_per_entity.delete( e );
			}
		}
	}
	
	static GetConnectedEntities( e, cable_type=sdCable.TYPE_ANY )
	{
		// Do not create arrays or sets to prevent left over arrays
		
		let set = sdCable.connected_entities_per_entity.get( e );
		
		if ( set )
		return sdCable.connected_entities_per_entity.get( e )[ cable_type ] || sdCable.empty_array;
		else
		return sdCable.empty_array;
	}
	static UpdateConnectedEntities( e )
	{
		if ( e )
		{
			let arr = sdCable.connected_entities_per_entity.get( e );

			if ( arr )
			{
				let set = sdCable.cables_per_entity.get( e );

				for ( let i = 0; i < sdCable.TYPE_LAST; i++ )
				arr[ i ].length = 0;

				set.forEach( ( cable )=>
				{
					if ( !cable.c || !cable.p ) // Happens rarely, on loading from snapshot, and also during creation of cable
					{
						//cable.remove();
					}
					else
					if ( cable.p === e )
					{
						if ( cable.t !== 0 )
						arr[ sdCable.TYPE_ANY ].push( cable.c );
						
						arr[ cable.t ].push( cable.c );
					}
					else
					if ( cable.c === e )
					{
						if ( cable.t !== 0 )
						arr[ sdCable.TYPE_ANY ].push( cable.p );
					
						arr[ cable.t ].push( cable.p );
					}
					else
					throw new Error( 'Completely unrelated cable?' );
				});
			}
			//else
			//debugger; // AddCableForEntity was never called for entity? Can happen as a result of removing last cable from entity
		}
	}
	
	get p()
	{
		return this._p;
	}
	get c()
	{
		return this._c;
	}
	set p( e )
	{
		let old = this.p;
		
		if ( e === old )
		return;
		
		//debugger;
		
		if ( this.p )
		{
			this.p.removeEventListener( 'REMOVAL', this.Wakeup );
			this.p.removeEventListener( 'MOVES', this.Wakeup );
			
			sdCable.RemoveCableFromEntity( this.p, this );
		}
		
		this._p = e;
		
		if ( this.p )
		{
			this.p.addEventListener( 'REMOVAL', this.Wakeup );
			this.p.addEventListener( 'MOVES', this.Wakeup );
			
			sdCable.AddCableForEntity( this.p, this );
		}
		
		sdCable.UpdateConnectedEntities( old );
		sdCable.UpdateConnectedEntities( this.p );
		sdCable.UpdateConnectedEntities( this.c );
		this.ScheduleNetworkEntitiesUpdate();
		this._update_version++;
	}
	set c( e )
	{
		let old = this.c;
		
		if ( e === old )
		return;
		
		//debugger;
		
		if ( this.c )
		{
			this.c.removeEventListener( 'REMOVAL', this.Wakeup );
			this.c.removeEventListener( 'MOVES', this.Wakeup );
			
			sdCable.RemoveCableFromEntity( this.c, this );
		}
		
		this._c = e;
		
		if ( this.c )
		{
			this.c.addEventListener( 'REMOVAL', this.Wakeup );
			this.c.addEventListener( 'MOVES', this.Wakeup );
			
			sdCable.AddCableForEntity( this.c, this );
		}
		
		sdCable.UpdateConnectedEntities( old );
		sdCable.UpdateConnectedEntities( this.p );
		sdCable.UpdateConnectedEntities( this.c );
		this.ScheduleNetworkEntitiesUpdate();
		this._update_version++;
	}
	SetType( type )
	{
		this.t = type;
		
		sdCable.UpdateConnectedEntities( this.p );
		sdCable.UpdateConnectedEntities( this.c );
		this._update_version++;
	}
	onMovementInRange( from_entity )
	{
		if ( from_entity === this.p || from_entity === this.c )
		{
			this.SetHiberState( sdEntity.HIBERSTATE_ACTIVE, false );
		}
	}
	onThink( GSPEED ) // Class-specific, if needed
	{
		if ( !this.p || !this.c )
		{
			if ( sdWorld.is_server )
			{
				debugger; // Should be always connected to something, for example to owner itself while being built. Can end up being not on client due to static entity count limit per sync
			}
			
			if ( sdWorld.is_server )
			this.remove();
		
			return;
		}
		
		if ( this.p._is_being_removed || this.c._is_being_removed )
		{
			if ( sdWorld.is_server )
			this.remove();
			else
			{
				/*if ( !this._debug_enforced )
				{
					this._debug_enforced = true;
					try
					{
						EnforceChangeLog( this.p, '_is_being_removed', false, false );
						EnforceChangeLog( this.c, '_is_being_removed', false, false );
					}catch(e){}
				}*/
				
				// Sometimes p and c can point towards same object by _net_id but removed version, yet client might know about new non-removed one. Not sure why it happens but it happens. Without it cables will float mid-air
				if ( this.p )
				this.p = sdEntity.entities_by_net_id_cache_map.get( this.p._net_id ) || this.p;
			
				if ( this.c )
				this.c = sdEntity.entities_by_net_id_cache_map.get( this.c._net_id ) || this.c;
			}
		
			return;
		}
		
		//if ( this.p.is_static && this.c.is_static )
		{
			if ( sdWorld.is_server )
			{
				this.x = this.p.x + this.d[ 0 ];
				this.y = this.p.y + this.d[ 1 ];
				
				if ( this.hitbox_x1 === this._hitbox_x1 && this.hitbox_x2 === this._hitbox_x2 &&
					 this.hitbox_y1 === this._hitbox_y1 && this.hitbox_y2 === this._hitbox_y2 )
				{
					if ( !sdWorld.is_singleplayer )
					if ( !this.p.IsPlayerClass() )
					if ( !this.c.IsPlayerClass() )
					this.SetHiberState( sdEntity.HIBERSTATE_HIBERNATED_NO_COLLISION_WAKEUP, false );
				}
				else
				{

					// Update taken area right before hibernation
					this._last_x = undefined;
					this._last_y = undefined;
					this._update_version++;
					/*
					if ( !this.p.hasEventListener( 'REMOVAL', this.Wakeup ) )
					{
						this.p.addEventListener( 'REMOVAL', this.Wakeup );
						this.p.addEventListener( 'MOVES', this.Wakeup );
					}

					if ( !this.c.hasEventListener( 'REMOVAL', this.Wakeup ) )
					{
						this.c.addEventListener( 'REMOVAL', this.Wakeup );
						this.c.addEventListener( 'MOVES', this.Wakeup );
					}*/
				}
			}
		}
		
		let pc_dx = this.p.x + this.d[ 0 ] - ( this.c.x + this.d[ 2 ] );
		let pc_dy = this.p.y + this.d[ 1 ] - ( this.c.y + this.d[ 3 ] );
		
		let di = sdWorld.Dist2D_Vector( pc_dx, pc_dy );
		
		if ( di < 1 )
		di = 1;
	
		let properties = sdCable.type_properties[ this.t ];
		
		if ( this._points )
		{
			if ( GSPEED > 0.6 )
			GSPEED = 0.6;
		
			this._points[ 0 ].x = this.p.x + this.d[ 0 ];
			this._points[ 0 ].y = this.p.y + this.d[ 1 ];
			this._points[ this._points.length - 1 ].x = this.c.x + this.d[ 2 ];
			this._points[ this._points.length - 1 ].y = this.c.y + this.d[ 3 ];
			
			let points_expected = ( di / 8 );
			
			if ( this.t === sdCable.TYPE_WIRELESS )
			points_expected = 2;
			
			if ( points_expected > 4 )
			if ( sdCable.counter > 8 )
			{
				points_expected = Math.max( 4, points_expected / 1.5 );
				//points_expected /= 1 + ( sdCable.counter - 8 ) * 0.3;
				if ( sdCable.counter > 16 )
				{
					//points_expected /= 2;
					points_expected = Math.max( 4, points_expected / 2 );
				}
			}
			
			if ( isNaN( points_expected ) )
			throw new Error( 'points_expected is NaN' );
			
			if ( points_expected > 32 )
			points_expected = 32;
		
			if ( points_expected < 2 )
			points_expected = 2;
		
			points_expected = Math.round( points_expected );
		
			while ( this._points.length < points_expected )
			{
				let r = ~~( Math.random() * ( this._points.length - 1 ) );
				
				this._points.splice( r + 1, 0, {
					x: ( this._points[ r ].x + this._points[ r + 1 ].x ) / 2,
					y: ( this._points[ r ].y + this._points[ r + 1 ].y ) / 2,
					sx: ( this._points[ r ].sx + this._points[ r + 1 ].sx ) / 2,
					sy: ( this._points[ r ].sy + this._points[ r + 1 ].sy ) / 2,
					cache:{x:0,y:0,exists:false}
				});
			}
			
			while ( this._points.length > points_expected )
			{
				let r = 1 + ~~( Math.random() * ( this._points.length - 2 ) );
				
				this._points.splice( r, 1 );
			}
			
			for ( let i = 0; i < this._points.length; i++ )
			{
				if ( i > 0 && i < this._points.length - 1 )
				{
					//this._points[ i ].cache:{x:0,y:0,exists:false}
					
					let xx = this._points[ i ].x + this._points[ i ].sx;
					let yy = this._points[ i ].y + this._points[ i ].sy;
					
					if ( sdWorld.inDist2D_Boolean( this._points[ i ].cache.x, this._points[ i ].cache.y, xx, yy, 5 ) )
					{
					}
					else
					{
						this._points[ i ].cache.x = xx;
						this._points[ i ].cache.y = yy;
						
						this._points[ i ].cache.exists = sdWorld.CheckWallExists( this._points[ i ].x + this._points[ i ].sx, this._points[ i ].y + this._points[ i ].sy, null, null, sdBlock.as_class_list );
					}
					
					//if ( !sdWorld.CheckWallExists( this._points[ i ].x + this._points[ i ].sx, this._points[ i ].y + this._points[ i ].sy, null, null, [ 'sdBlock' ] ) )
					if ( !this._points[ i ].cache.exists )
					{
						this._points[ i ].x += this._points[ i ].sx;
						this._points[ i ].y += this._points[ i ].sy;
						
						this._points[ i ].sy += sdWorld.gravity * GSPEED;
						
						this._points[ i ].sx = sdWorld.MorphWithTimeScale( this._points[ i ].sx, 0, 0.95, GSPEED );
						this._points[ i ].sy = sdWorld.MorphWithTimeScale( this._points[ i ].sy, 0, 0.95, GSPEED );
					}
					else
					{
						this._points[ i ].sx = sdWorld.MorphWithTimeScale( this._points[ i ].sx, 0, 0.7, GSPEED );
						this._points[ i ].sy = sdWorld.MorphWithTimeScale( this._points[ i ].sy, 0, 0.7, GSPEED );
					}
					
					
					//if ( iter === 1 )
					{
						// Forcing linear shape when stretched
						let cx = this._points[ 0 ].x * ( 1 - i / ( this._points.length - 1 ) ) + this._points[ this._points.length - 1 ].x * ( i / ( this._points.length - 1 ) );
						let cy = this._points[ 0 ].y * ( 1 - i / ( this._points.length - 1 ) ) + this._points[ this._points.length - 1 ].y * ( i / ( this._points.length - 1 ) );

						let p2 = Math.pow( Math.min( 1, di / ( properties.max_distance - 32 ) ), 32 ) * 0.5 * GSPEED;
						this._points[ i ].sx += ( cx - this._points[ i ].x ) * p2 * 0.5;
						this._points[ i ].sy += ( cy - this._points[ i ].y ) * p2 * 0.5;
						this._points[ i ].x += ( cx - this._points[ i ].x ) * p2;
						this._points[ i ].y += ( cy - this._points[ i ].y ) * p2;
					}
				}
				
				for ( let iter = 1; iter <= 2; iter++ )
				if ( i < this._points.length - iter )
				{
					let target_di = di / ( this._points.length - 1 ) * iter;
					let cur_di = sdWorld.Dist2D( this._points[ i ].x, this._points[ i ].y, this._points[ i + iter ].x, this._points[ i + iter ].y );

					if ( cur_di > 0.001 )
					{
						let p = 1 / cur_di * Math.min( 10, cur_di - target_di ) * 0.5 * GSPEED;
						
						let dx = ( this._points[ i + iter ].x - this._points[ i ].x );
						let dy = ( this._points[ i + iter ].y - this._points[ i ].y );

						if ( i > 0 && i < this._points.length - 1 )
						{
							this._points[ i ].sx += dx * p;
							this._points[ i ].sy += dy * p;

							this._points[ i ].x += dx * p;
							this._points[ i ].y += dy * p;
							
						}
						
						if ( i + iter > 0 && i + iter < this._points.length - 1 )
						{
							this._points[ i + iter ].sx -= dx * p;
							this._points[ i + iter ].sy -= dy * p;

							this._points[ i + iter ].x -= dx * p;
							this._points[ i + iter ].y -= dy * p;
						}
					}
				}
			
			}
		}
		
		if ( di > properties.max_distance - 32 )
		{
			let force = Math.pow( 1 - ( properties.max_distance - di ) / 32, 2 );
			
			if ( typeof this.p.sx !== 'undefined' )
			{
				this.p.sx -= pc_dx / di * force * 400 / this.p.mass;
				this.p.sy -= pc_dy / di * force * 400 / this.p.mass;
				
				if ( this.p.IsPlayerClass() )
				this.p.ApplyServerSidePositionAndVelocity( true, -pc_dx / di * force * 400 / this.p.mass, -pc_dy / di * force * 400 / this.p.mass );
			
				if ( this.p._hiberstate === sdEntity.HIBERSTATE_HIBERNATED )
				this.p.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
			}
			if ( typeof this.c.sx !== 'undefined' )
			{
				this.c.sx += pc_dx / di * force * 400 / this.c.mass;
				this.c.sy += pc_dy / di * force * 400 / this.c.mass;
				
				if ( this.c.IsPlayerClass() )
				this.c.ApplyServerSidePositionAndVelocity( true, pc_dx / di * force * 400 / this.p.mass, pc_dy / di * force * 400 / this.c.mass );
			
				if ( this.c._hiberstate === sdEntity.HIBERSTATE_HIBERNATED )
				this.c.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
			}
		}
		
		if ( di > properties.max_distance )
		{
			if ( sdWorld.is_server )
			{
				this.remove();
				return;
			}
		}
	}
	
	/*static GlobalCableThink( GSPEED ) 2% of total performance was going there. Replaced with chain reaction-based waking up, which could have similar performance but with possiblity for different parts of cable networks to hibernate
	{
		for ( let i = 0; i < sdCable.cables.length; i++ )
		{
			let cable = sdCable.cables[ i ];
			//sdCable.cables.forEach( ( cable )=>
			//{
				if ( cable.t === sdCable.TYPE_MATTER )
				{
					if ( cable._p )
					if ( cable._c )
					if ( cable._p._hiberstate === sdEntity.HIBERSTATE_ACTIVE || cable._c._hiberstate === sdEntity.HIBERSTATE_ACTIVE )
					{
						cable._p.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
						cable._c.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );
						
						let hungry_p = cable._p._is_cable_priority;
						let hungry_c = cable._c._is_cable_priority;
						if ( ( hungry_p && hungry_c ) || ( !hungry_p && !hungry_c ) )
						{
							cable._p.TransferMatter( cable._c, 0.1, GSPEED * 4, true ); // Maximum efficiency over cables? At least prioritizing it should make sense. Maximum efficiency can cause matter being transfered to just like 1 connected entity
							cable._c.TransferMatter( cable._p, 0.1, GSPEED * 4, true ); // Maximum efficiency over cables? At least prioritizing it should make sense. Maximum efficiency can cause matter being transfered to just like 1 connected entity
						}
						else
						if ( hungry_p )
						{
							cable._c.TransferMatter( cable._p, 0.1, GSPEED * 4, true );
						}
						else
						{
							cable._p.TransferMatter( cable._c, 0.1, GSPEED * 4, true );
						}
					}
				}
			//});
		}
	}
	*/
	
	GetAccurateDistance( xx, yy ) // Used on client-side when right clicking on cables (also during cursor hovering for context menu and hint), also on server when distance between cable and player is measured
	{
		if ( this.t === sdCable.TYPE_WIRELESS )
		{
			let real_di = Math.min( 
					sdWorld.Dist2D(	xx, 
								yy, 
								this.p.x + this.d[ 0 ], 
								this.p.y + this.d[ 1 ]
					),
					sdWorld.Dist2D(	xx, 
								yy, 
								this.c.x + this.d[ 2 ], 
								this.c.y + this.d[ 3 ]
					)
			);
	
			if ( sdWorld.is_server )
			return real_di;
			else
			{
				if ( real_di > 20 )
				return real_di;
			}
		}
		
		if ( this.p && this.c )
		{
			let cursor = { 
							x: xx, 
							y: yy 
						};
			if ( this._points )
			{
				let best_di = Infinity;
				
				for ( let i = 0; i < this._points.length - 1; i++ )
				{
					let di = sdWorld.distToSegment( 
						cursor, 
						this._points[ i ], 
						this._points[ i + 1 ]);
						
					if ( best_di > di )
					best_di = di;
				}
				return best_di;
			}
			else
			{
				return sdWorld.distToSegment( 
						cursor, 
						{
							x: this.p.x + this.d[ 0 ],
							y: this.p.y + this.d[ 1 ]
						}, 
						{
							x: this.c.x + this.d[ 2 ],
							y: this.c.y + this.d[ 3 ]
						}); // p is tested point, v and w is a segment;
			}
		}
	
		return sdWorld.Dist2D(	xx, 
								yy, 
								Math.min( Math.max( this.x + this._hitbox_x1, xx ), this.x + this._hitbox_x2 ), 
								Math.min( Math.max( this.y + this._hitbox_y1, yy ), this.y + this._hitbox_y2 ) );
	}
	
	HasClearLineOfSightForManagement( executer_character ) // Used to stop cables from being cut or reconfigured through walls
	{
		// The server does not have the sagging cable shape ( the `_points` are
		// built on client-side only ), so cable proximity is measured against the
		// straight segment between the two endpoints. That segment can pass right
		// through walls, which previously let players cut or reconfigure cables
		// from the far side of a wall they could not actually reach. Require a
		// clear line of sight ( no sdBlock walls ) from the player to the nearest
		// point of that segment.
		//
		// This is a no-op for normal play: point-blank actions ( the common case )
		// are closer than the line-of-sight sampling step and always pass, and a
		// player can always reach a cable's own endpoints. Only operating on a
		// cable through a wall is rejected.
		if ( !this.p || !this.c )
		return true; // Malformed cable, let the existing onThink cleanup handle it

		let cx = executer_character.x + ( executer_character.hitbox_x1 + executer_character.hitbox_x2 ) / 2;
		let cy = executer_character.y + ( executer_character.hitbox_y1 + executer_character.hitbox_y2 ) / 2;

		sdWorld.distToSegment(
			{ x: cx, y: cy },
			{ x: this.p.x + this.d[ 0 ], y: this.p.y + this.d[ 1 ] },
			{ x: this.c.x + this.d[ 2 ], y: this.c.y + this.d[ 3 ] } ); // Parks the nearest point in sdWorld.reusable_closest_point

		return sdWorld.CheckLineOfSight( cx, cy, sdWorld.reusable_closest_point.x, sdWorld.reusable_closest_point.y, null, null, sdBlock.vision_block_class_list );
	}

	DrawBG( ctx, attached )
	//Draw( ctx, attached )
	{
		/*ctx.filter = this.filter;//'hue-rotate(90deg)';
		
		ctx.drawImageFilterCache( sdCable.img_lamp, -16, -16 );
		
		if ( typeof ctx.DrawLamp !== 'undefined' )
		{
			ctx.DrawLamp( this.x, this.y );
		}*/
		
		//ctx.fillRect( -4, -4, 8, 8 );
		
		let properties = sdCable.type_properties[ this.t ];
		
		for ( let stage = ( sdWorld.hovered_entity === this ? 0 : 1 ); stage < 2; stage++ )
		//let stage = 1;
		{
			
			ctx.fillStyle = properties.color;
			ctx.globalAlpha = properties.opacity;
			
			if ( this.t === sdCable.TYPE_WIRELESS )
			{
				ctx.fillStyle = properties.by_node_variation[ this.v ];
				
				let executer_character = sdWorld.my_entity;
				if ( this.GetAccurateDistance( executer_character.x + ( executer_character.hitbox_x1 + executer_character.hitbox_x2 ) / 2, executer_character.y + ( executer_character.hitbox_y1 + executer_character.hitbox_y2 ) / 2 ) >= 32 )
				{
					ctx.globalAlpha *= 0.15;
				}
			}
		
			let radius = properties.width;

			if ( stage === 0 )
			{
				radius += 0.5;
				
				if ( sdWorld.hovered_entity === this )
				ctx.fillStyle = '#ffffff';
				else
				ctx.fillStyle = '#000000';
			}

			for ( let i = 0; i < this._points.length - 1; i++ )
			{
				ctx.save();
				{
					let dx = this._points[ i + 1 ].x - this._points[ i ].x;
					let dy = this._points[ i + 1 ].y - this._points[ i ].y;

					ctx.translate( -this.x + this._points[ i ].x, -this.y + this._points[ i ].y );

					ctx.rotate( Math.atan2( dy, dx ) - Math.PI / 2 );

					ctx.fillRect( -radius, -radius, radius * 2, radius * 2 + sdWorld.Dist2D_Vector( dx,dy ) );

				}
				ctx.restore();
			}
		}

		ctx.filter = 'none';
	}
	get title()
	{
		return ( this.t === sdCable.TYPE_WIRELESS ) ? 'Wireless connection' : 'Cable';
	}
	DrawHUD( ctx, attached ) // foreground layer
	{
		sdEntity.Tooltip( ctx, this.title );
	}
	
	ScheduleNetworkEntitiesUpdate()
	{
		if ( this.p && this.c )
		{
			const method = ( ent )=>
			{
				if ( ent._hiberstate === sdEntity.HIBERSTATE_HIBERNATED )
				ent.SetHiberState( sdEntity.HIBERSTATE_ACTIVE );

				if ( typeof ent._update_version !== 'undefined' )
				ent._update_version++;

				return false;
			};

			this.p.GetComWiredCache( method );
			this.c.GetComWiredCache( method ); // Why was it commented out?
			
			
			this.p.FindObjectsInACableNetwork( sdEntity.CableCacheFlushMethod );
			this.c.FindObjectsInACableNetwork( sdEntity.CableCacheFlushMethod );
		}
		else
		{
		}
	}
	
	_Deletion()
	{
		if ( sdWorld.is_server )
		{
			// Trigger updates for everything within network
			this.ScheduleNetworkEntitiesUpdate();

			this.p = null;
			this.c = null;
			
			/*if ( this.p )
			{
				//if ( this.p.hasEventListener( 'REMOVAL', this.Wakeup ) )
				this.p.removeEventListener( 'REMOVAL', this.Wakeup );
				this.p.removeEventListener( 'MOVES', this.Wakeup );
			}

			if ( this.c )
			{
				//if ( this.c.hasEventListener( 'REMOVAL', this.Wakeup ) )
				this.c.removeEventListener( 'REMOVAL', this.Wakeup );
				this.c.removeEventListener( 'MOVES', this.Wakeup );
			}*/
		}
		else
		{
			// Why not do these here too? Will be used for visuals on client-side
			this.p = null;
			this.c = null;
			
			sdCable.counter--;
		}
		
		//sdCable.cables.delete( this );
		let id = sdCable.cables.indexOf( this );
		if ( id !== -1 )
		sdCable.cables.splice( id, 1 );
		else
		debugger;
	}
	
	onRemove() // Class-specific, if needed
	{
		this._Deletion();
	}
	onRemoveAsFakeEntity() // Will be called instead of onRemove() if entity was never added to world
	{
		this._Deletion();
	}
	
	
	
	ExecuteContextCommand( command_name, parameters_array, executer_character, executer_socket ) // New way of right click execution. command_name and parameters_array can be anything! Pay attention to typeof checks to avoid cheating & hacking here. Check if current entity still exists as well (this._is_being_removed). executer_character can be null, socket can't be null
	{
		if ( !this._is_being_removed )
		if ( executer_character )
		if ( executer_character.hea > 0 )
		{
			if ( sdArea.CheckPointDamageAllowed( executer_character.x, executer_character.y ) || this.p === executer_character || this.c === executer_character )
			{
				if ( this.GetAccurateDistance( executer_character.x + ( executer_character.hitbox_x1 + executer_character.hitbox_x2 ) / 2, executer_character.y + ( executer_character.hitbox_y1 + executer_character.hitbox_y2 ) / 2 ) < 32 )
				{
					if ( executer_character.is( sdPlayerDrone ) ||
						 ( executer_character._inventory[ sdGun.classes[ sdGun.CLASS_CABLE_TOOL ].slot ] && 
						   executer_character._inventory[ sdGun.classes[ sdGun.CLASS_CABLE_TOOL ].slot ].class === sdGun.CLASS_CABLE_TOOL ) )
					{
						// Cables can not be cut or reconfigured through a wall. Wireless
						// links ( managed at range near nodes ) and cables attached to the
						// player themselves are exempt.
						if ( this.t !== sdCable.TYPE_WIRELESS )
						if ( this.p !== executer_character && this.c !== executer_character )
						if ( !this.HasClearLineOfSightForManagement( executer_character ) )
						{
							if ( executer_socket )
							executer_socket.SDServiceMessage( 'Cable is obstructed by a wall' );
							return;
						}

						if ( command_name === 'CUT_CABLE' )
						{
							if ( this._shielded && !this._shielded._is_being_removed && this._shielded.protect_cables )
							executer_character.Say( 'Protected by the base shielding unit... Really?' );
							else
							if ( this._shielded && !this._shielded._is_being_removed && !sdCable.AllowedCableInteraction( executer_character, this ) )
							executer_character.Say( 'A communication node prevents me. Did I forget to subscribe to a communication node somewhere?' );
							else
							this.remove();
						}
						else
						if ( command_name === 'SET_TYPE' )
						{
							if ( this.t !== sdCable.TYPE_WIRELESS )
							if ( typeof parameters_array[ 0 ] === 'number' )
							if ( !isNaN( parameters_array[ 0 ] ) )
							if ( parameters_array[ 0 ] === sdCable.TYPE_MATTER ||
								 parameters_array[ 0 ] === sdCable.TYPE_LIQUID )
							//if ( parameters_array[ 0 ] > sdCable.TYPE_ANY )
							//if ( parameters_array[ 0 ] < sdCable.TYPE_LAST )
							{
								this.SetType( parameters_array[ 0 ] );
								executer_socket.SDServiceMessage( 'Cable transfer resource set' );
							}
						}
					}
					else
					executer_character.Say( 'I\'d need cable management tool' );
				}
				else
				{
					if ( this.t === sdCable.TYPE_WIRELESS )
					executer_socket.SDServiceMessage( 'This connection can be only managed near wireless nodes' );
					else
					executer_socket.SDServiceMessage( 'Cable is too far. Try staying near one of cable\'s end points' );
				
					return;
				}
			}
			else
			{
				if ( this.t === sdCable.TYPE_WIRELESS )
				executer_socket.SDServiceMessage( 'Connection is in damage & build restricted area' );
				else
				executer_socket.SDServiceMessage( 'Cable is in damage & build restricted area' );
			
				return;
			}
		}
	}
	PopulateContextOptions( executer_character ) // This method only executed on client-side and should tell game what should be sent to server + show some captions. Use sdWorld.my_entity to reference current player
	{
		if ( !this._is_being_removed )
		if ( executer_character )
		if ( executer_character.hea > 0 )
		//if ( sdArea.CheckPointDamageAllowed( executer_character.x, executer_character.y ) || this.p === executer_character || this.c === executer_character )
		if ( this.GetAccurateDistance( executer_character.x + ( executer_character.hitbox_x1 + executer_character.hitbox_x2 ) / 2, executer_character.y + ( executer_character.hitbox_y1 + executer_character.hitbox_y2 ) / 2 ) < 20 ) // 32 can cause door to be "hackable" if first socket was on top
		{
			if ( this.t === sdCable.TYPE_WIRELESS )
			{
				this.AddContextOption( 'Terminate connection', 'CUT_CABLE', [] );
			}
			else
			{
				this.AddContextOption( 'Cut cable', 'CUT_CABLE', [] );
				this.AddContextOption( 'Transfer matter', 'SET_TYPE', [ sdCable.TYPE_MATTER ] );
				//this.AddContextOption( 'Transfer oxygen', 'SET_TYPE', [ sdCable.TYPE_AIR ] );
				this.AddContextOption( 'Transfer liquid', 'SET_TYPE', [ sdCable.TYPE_LIQUID ] );
				/*this.AddContextOption( 'Transfer IO-1 signals', 'SET_TYPE', [ sdCable.TYPE_IO1 ] );
				this.AddContextOption( 'Transfer IO-2 signals', 'SET_TYPE', [ sdCable.TYPE_IO2 ] );
				this.AddContextOption( 'Transfer IO-3 signals', 'SET_TYPE', [ sdCable.TYPE_IO3 ] );*/
			}
		}
	}
}
//sdCable.init_class();

export default sdCable;
