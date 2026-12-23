-- Mini lettore di Spotify: comandi all'app Spotify aperta su questo Mac (src-tauri/src/spotify.rs).
-- Argomenti: comando, valore. Risposta: "off" se Spotify è chiuso, altrimenti i dati della canzone separati da U+001F.
on run argv
	set verb to item 1 of argv
	set arg to item 2 of argv
	-- chiedere se è aperta non la apre e non chiede permessi
	if application id "com.spotify.client" is not running then return "off"
	-- se Spotify si blocca il lettore non resta fermo due minuti, come farebbe da solo
	with timeout of 8 seconds
		tell application id "com.spotify.client"
			if verb is "toggle" then
				playpause
			else if verb is "pause" then
				pause
			else if verb is "next" then
				next track
			else if verb is "previous" then
				-- a canzone avviata Spotify tornerebbe solo all'inizio della stessa
				set player position to 0
				previous track
			else if verb is "volume" then
				set sound volume to (arg as integer)
			else if verb is "seek" then
				set player position to (arg as integer)
			else if verb is "shuffle" then
				set shuffling to not shuffling
			else if verb is "repeat" then
				set repeating to not repeating
			else if verb is "link" then
				play track arg
			end if
			if verb is not "status" then delay 0.3
			set how to "stopped"
			if player state is playing then set how to "playing"
			if player state is paused then set how to "paused"
			set {songName, songArtist, songCover, songLength, songPosition} to {"", "", "", 0, 0}
			try
				set songName to name of current track
				set songArtist to artist of current track
				set songLength to (duration of current track) div 1000
				set songPosition to (player position) div 1
			end try
			try
				set songCover to artwork url of current track
				if songCover is missing value then set songCover to ""
			end try
			set {mixed, again} to {"0", "0"}
			if shuffling then set mixed to "1"
			if repeating then set again to "1"
			set level to sound volume
		end tell
	end timeout
	set AppleScript's text item delimiters to character id 31
	return {how, songName, songArtist, songCover, songLength, songPosition, level, mixed, again} as text
end run
