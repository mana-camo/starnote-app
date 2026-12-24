!macro customHeader
  !ifndef MUI_WELCOMEFINISHPAGE_BITMAP
    !define MUI_WELCOMEFINISHPAGE_BITMAP "${BUILD_RESOURCES_DIR}\installerSidebar.bmp"
  !endif
  !ifndef MUI_UNWELCOMEFINISHPAGE_BITMAP
    !define MUI_UNWELCOMEFINISHPAGE_BITMAP "${BUILD_RESOURCES_DIR}\installerSidebar.bmp"
  !endif
  !ifndef MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH
    !define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH AspectFitHeight
  !endif
  !ifndef MUI_UNWELCOMEFINISHPAGE_BITMAP_STRETCH
    !define MUI_UNWELCOMEFINISHPAGE_BITMAP_STRETCH AspectFitHeight
  !endif
  !ifndef MUI_HEADERIMAGE
    !define MUI_HEADERIMAGE
  !endif
  !ifndef MUI_HEADERIMAGE_RIGHT
    !define MUI_HEADERIMAGE_RIGHT
  !endif
  !ifndef MUI_HEADERIMAGE_BITMAP
    !define MUI_HEADERIMAGE_BITMAP "${BUILD_RESOURCES_DIR}\installerHeader.bmp"
  !endif
!macroend

!macro customInit
  SetShellVarContext all
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetShellVarContext current
    RMDir /r "$APPDATA\starnote-app"
    RMDir /r "$APPDATA\StarNote"
    RMDir /r "$LOCALAPPDATA\starnote-app"
    RMDir /r "$LOCALAPPDATA\StarNote"
    RMDir /r "$LOCALAPPDATA\starnote-app-updater"
    SetShellVarContext all
  ${endIf}
!macroend
