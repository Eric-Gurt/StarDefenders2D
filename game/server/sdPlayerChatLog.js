/* global sdWorld */

import fs from 'fs';

class sdPlayerChatLog
{
	constructor()
	{
		this.directory = sdWorld.server_config_path_const.replace( /server_config(\d*)\.js$/, 'player_chat_logs$1' );
		this.maximum_file_size = 10 * 1024 * 1024;
		this.current_path = null;
		this.current_size = 0;
		this.sequence = 0;
		this.pending_lines = [];
		this.flush_scheduled = false;

		try
		{
			fs.mkdirSync( this.directory, { recursive: true } );
		}
		catch ( e )
		{
			console.warn( 'Unable to create player chat log directory: ' + e );
		}

	}
	GetTimestamp()
	{
		return new Date().toISOString().replace( /[:.]/g, '-' );
	}
	OpenNextFile()
	{
		let timestamp = this.GetTimestamp();
		let path;
		do
		{
			path = this.directory + '/player_chat_' + timestamp + '_' + ( this.sequence++ ) + '.log';
		}
		while ( fs.existsSync( path ) );

		this.current_path = path;
		this.current_size = 0;
	}
	Write( type, name, message='' )
	{
		if ( typeof name !== 'string' || name.length === 0 )
		return;

		name = name.replace( /[\r\n]/g, ' ' ).slice( 0, 100 );
		message = message.replace( /[\r\n]/g, ' ' ).slice( 0, 1000 );

		let line = new Date().toISOString() + ' [' + type + '] ' + name;
		if ( message.length > 0 )
		line += ': ' + message;
		line += '\n';

		let size = Buffer.byteLength( line, 'utf8' );
		if ( size > this.maximum_file_size )
		return;

		if ( this.current_path === null || this.current_size + size > this.maximum_file_size )
		{
			try
			{
				this.OpenNextFile();
			}
			catch ( e )
			{
				console.warn( 'Unable to open player chat log: ' + e );
				return;
			}
		}

		this.pending_lines.push({ path: this.current_path, line: line });
		this.current_size += size;

		if ( this.current_size >= this.maximum_file_size )
		this.current_path = null;

		if ( !this.flush_scheduled )
		{
			this.flush_scheduled = true;
			setImmediate( () => this.Flush() );
		}
	}
	Flush()
	{
		let pending_lines = this.pending_lines;
		this.pending_lines = [];
		this.flush_scheduled = false;

		let lines_by_path = new Map();
		for ( let i = 0; i < pending_lines.length; i++ )
		{
			let line = pending_lines[ i ];
			lines_by_path.set( line.path, ( lines_by_path.get( line.path ) || '' ) + line.line );
		}

		try
		{
			for ( let [ path, lines ] of lines_by_path )
			fs.appendFileSync( path, lines, 'utf8' );
		}
		catch ( e )
		{
			console.warn( 'Unable to write player chat log: ' + e );
		}
	}

	FlushSync()
	{
		if ( this.pending_lines.length === 0 )
		return;

		let pending_lines = this.pending_lines;
		this.pending_lines = [];
		this.flush_scheduled = false;

		try
		{
			for ( let i = 0; i < pending_lines.length; i++ )
			fs.appendFileSync( pending_lines[ i ].path, pending_lines[ i ].line, 'utf8' );
		}
		catch ( e )
		{
			console.warn( 'Unable to write player chat log: ' + e );
		}
	}
	Join( character )
	{
		if ( character.is( sdWorld.entity_classes.sdPlayerSpectator ) )
		return;

		this.Write( 'JOIN', character.title );
	}
	Leave( character, reason )
	{
		if ( character.is( sdWorld.entity_classes.sdPlayerSpectator ) )
		return;

		this.Write( 'LEAVE', character.title, reason );
	}
	Chat( character, message )
	{
		if ( character.is( sdWorld.entity_classes.sdPlayerSpectator ) )
		return;

		this.Write( 'CHAT', character.title, message );
	}
	MenuChat( menu_chat_uid, message )
	{
		this.Write( 'MENU_CHAT', 'Menu #' + menu_chat_uid, message );
	}
}

export default sdPlayerChatLog;
