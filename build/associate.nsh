; Offers Infinity Player for audio files ("Open with" and Settings > Default apps). It never takes over by itself: Windows leaves that choice to the person.
!macro assocExt EXT
  WriteRegStr HKCU "Software\Classes\.${EXT}\OpenWithProgids" "InfinityPlayer.Audio" ""
  WriteRegStr HKCU "Software\InfinityPlayer\Capabilities\FileAssociations" ".${EXT}" "InfinityPlayer.Audio"
!macroend
!macro unassocExt EXT
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "InfinityPlayer.Audio"
!macroend
!macro eachExt M
  !insertmacro ${M} mp3
  !insertmacro ${M} mpga
  !insertmacro ${M} m4a
  !insertmacro ${M} m4b
  !insertmacro ${M} m4r
  !insertmacro ${M} aac
  !insertmacro ${M} flac
  !insertmacro ${M} wav
  !insertmacro ${M} ogg
  !insertmacro ${M} oga
  !insertmacro ${M} opus
  !insertmacro ${M} weba
  !insertmacro ${M} wma
  !insertmacro ${M} aif
  !insertmacro ${M} aiff
  !insertmacro ${M} aifc
  !insertmacro ${M} ape
  !insertmacro ${M} wv
  !insertmacro ${M} tta
  !insertmacro ${M} tak
  !insertmacro ${M} mpc
  !insertmacro ${M} ac3
  !insertmacro ${M} eac3
  !insertmacro ${M} dts
  !insertmacro ${M} amr
  !insertmacro ${M} 3ga
  !insertmacro ${M} caf
  !insertmacro ${M} au
  !insertmacro ${M} snd
  !insertmacro ${M} w64
  !insertmacro ${M} voc
  !insertmacro ${M} mka
  !insertmacro ${M} ra
  !insertmacro ${M} spx
  !insertmacro ${M} shn
  !insertmacro ${M} dsf
  !insertmacro ${M} dff
  !insertmacro ${M} mp2
  !insertmacro ${M} mp1
  !insertmacro ${M} oma
!macroend
!macro customInstall
  WriteRegStr HKCU "Software\Classes\InfinityPlayer.Audio" "" "Audio file"
  WriteRegStr HKCU "Software\Classes\InfinityPlayer.Audio\DefaultIcon" "" "$INSTDIR\Infinity Player.exe,0"
  WriteRegStr HKCU "Software\Classes\InfinityPlayer.Audio\shell\open\command" "" '"$INSTDIR\Infinity Player.exe" "%1"'
  WriteRegStr HKCU "Software\InfinityPlayer\Capabilities" "ApplicationName" "Infinity Player"
  WriteRegStr HKCU "Software\InfinityPlayer\Capabilities" "ApplicationDescription" "Music, radio and podcast player"
  WriteRegStr HKCU "Software\InfinityPlayer\Capabilities" "ApplicationIcon" "$INSTDIR\Infinity Player.exe,0"
  !insertmacro eachExt assocExt
  WriteRegStr HKCU "Software\RegisteredApplications" "Infinity Player" "Software\InfinityPlayer\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  !insertmacro eachExt unassocExt
  DeleteRegValue HKCU "Software\RegisteredApplications" "Infinity Player"
  DeleteRegKey HKCU "Software\InfinityPlayer"
  DeleteRegKey HKCU "Software\Classes\InfinityPlayer.Audio"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
