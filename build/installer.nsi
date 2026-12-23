; Windows installer that can be built on Linux without Wine: makensis -DSRC=release/win-unpacked -DOUT=release/Infinity-Player-1.1.0-Setup.exe build/installer.nsi
Unicode true
!include "MUI2.nsh"
!include "${__FILEDIR__}/associate.nsh"
Name "Infinity Player"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Infinity Player"
SetCompressor /SOLID lzma
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\InfinityPlayer"
!define MUI_ICON "${ICO}"
!define MUI_UNICON "${ICO}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Infinity Player.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
VIProductVersion "1.1.0.0"
VIAddVersionKey "ProductName" "Infinity Player"
VIAddVersionKey "FileDescription" "Infinity Player Setup"
VIAddVersionKey "FileVersion" "1.1.0"
VIAddVersionKey "LegalCopyright" "VOG Audio"
; The folder is fixed on purpose, so uninstalling can never remove anything else.
Section
  retry:
  ClearErrors
  Delete "$INSTDIR\Infinity Player.exe"
  IfErrors 0 go
  MessageBox MB_RETRYCANCEL "Close Infinity Player, then choose Retry." IDRETRY retry
  Abort
  go:
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Infinity Player.lnk" "$INSTDIR\Infinity Player.exe"
  CreateShortcut "$DESKTOP\Infinity Player.lnk" "$INSTDIR\Infinity Player.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Infinity Player"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "1.1.0"
  WriteRegStr HKCU "${KEY}" "Publisher" "VOG Audio"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Infinity Player.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  !insertmacro customInstall
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Infinity Player.lnk"
  Delete "$DESKTOP\Infinity Player.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  !insertmacro customUnInstall
SectionEnd
