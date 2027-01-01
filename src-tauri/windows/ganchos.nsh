; Registra o LD-Prompt no Windows ao instalar e desfaz tudo ao desinstalar.
; Textos sem acento: o NSIS leria este arquivo na codificacao da maquina que compila.

!define NOME_DO_MENU "LD-Prompt"
!define CAMINHO_DO_PROGRAMA "Software\Microsoft\Windows\CurrentVersion\App Paths\${MAINBINARYNAME}.exe"

; Item "Abrir no LD-Prompt" do botao direito do Explorer.
!macro RegistrarMenu TIPO
  WriteRegStr SHCTX "Software\Classes\${TIPO}\shell\${NOME_DO_MENU}" "" "Abrir no LD-Prompt"
  WriteRegStr SHCTX "Software\Classes\${TIPO}\shell\${NOME_DO_MENU}" "Icon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  ; Sem o "\." do fim, a barra de "C:\" anularia a aspa.
  WriteRegStr SHCTX "Software\Classes\${TIPO}\shell\${NOME_DO_MENU}\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%V\.$\""
!macroend

!macro RemoverMenu TIPO
  DeleteRegKey SHCTX "Software\Classes\${TIPO}\shell\${NOME_DO_MENU}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro RegistrarMenu "Directory"
  !insertmacro RegistrarMenu "Directory\Background"
  !insertmacro RegistrarMenu "Drive"
  ; Deixa digitar "ld-prompt" na barra de enderecos do Explorer e no Win+R.
  WriteRegStr SHCTX "${CAMINHO_DO_PROGRAMA}" "" "$INSTDIR\${MAINBINARYNAME}.exe"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro RemoverMenu "Directory"
  !insertmacro RemoverMenu "Directory\Background"
  !insertmacro RemoverMenu "Drive"
  DeleteRegKey SHCTX "${CAMINHO_DO_PROGRAMA}"
!macroend
