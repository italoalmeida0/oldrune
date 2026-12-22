// Open OldRune — Complete Client UI Strings for Security, Makeover, Login & ContextMenu
// Strictly EN | PT-BR | ES. HARD RULE: Item, NPC, Place, Spell & Prayer names stay 100% original English.

import { getLang, tAction, type SupportedLang } from './index.js';

const EXTRA_STRINGS = {
  // ---- Common ----
  'common.close': { en: 'Close', 'pt-BR': 'Fechar', es: 'Cerrar' },
  'common.cancel': { en: 'Cancel', 'pt-BR': 'Cancelar', es: 'Cancelar' },
  'common.confirm': { en: 'Confirm', 'pt-BR': 'Confirmar', es: 'Confirmar' },
  'common.auto': { en: 'Auto', 'pt-BR': 'Auto', es: 'Auto' },

  // ---- AccountSecurityModal ----
  'sec.closeAria': {
    en: 'Close Account Security',
    'pt-BR': 'Fechar Segurança da Conta',
    es: 'Cerrar Seguridad de Cuenta',
  },
  'sec.tabEmail': { en: 'Email', 'pt-BR': 'E-mail', es: 'Correo' },
  'sec.tab2faOn': { en: '2FA (ON)', 'pt-BR': '2FA (Ativo)', es: '2FA (Activo)' },
  'sec.tab2faOff': { en: '2FA (OFF)', 'pt-BR': '2FA (Inativo)', es: '2FA (Inactivo)' },
  'sec.stripEmail': { en: 'Email:', 'pt-BR': 'E-mail:', es: 'Correo:' },
  'sec.notSet': { en: 'Not set', 'pt-BR': 'Não definido', es: 'Sin definir' },
  'sec.strip2fa': { en: '2FA:', 'pt-BR': '2FA:', es: '2FA:' },
  'sec.2faEnabledStrip': {
    en: 'Enabled ({count} backup)',
    'pt-BR': 'Ativo ({count} códigos)',
    es: 'Activo ({count} códigos)',
  },
  'sec.2faDisabledStrip': { en: 'Disabled', 'pt-BR': 'Desativado', es: 'Desactivado' },
  'sec.loading': {
    en: 'Loading account security details...',
    'pt-BR': 'Carregando segurança da conta...',
    es: 'Cargando seguridad de la cuenta...',
  },
  'sec.errNoToken': {
    en: 'Session token unavailable. Please log in again.',
    'pt-BR': 'Token de sessão indisponível. Faça login novamente.',
    es: 'Token de sesión no disponible. Inicia sesión nuevamente.',
  },
  'sec.errUnreachable': {
    en: 'Unable to reach Open OldRune server.',
    'pt-BR': 'Não foi possível conectar ao servidor Open OldRune.',
    es: 'No se pudo conectar con el servidor de Open OldRune.',
  },
  'sec.errLoad': {
    en: 'Could not load account security settings.',
    'pt-BR': 'Não foi possível carregar as configurações de segurança.',
    es: 'No se pudieron cargar los ajustes de seguridad.',
  },
  'sec.copied': {
    en: '{label} copied to clipboard.',
    'pt-BR': '{label} copiado para a área de transferência.',
    es: '{label} copiado al portapapeles.',
  },
  'sec.copyManual': {
    en: 'Select and copy the {label} manually.',
    'pt-BR': 'Selecione e copie o(a) {label} manualmente.',
    es: 'Selecciona y copia {label} manualmente.',
  },
  'sec.emailUpdateInfo': {
    en: 'Update the email address linked to your account for password recovery.',
    'pt-BR': 'Atualize o e-mail vinculado à sua conta para recuperação de senha.',
    es: 'Actualiza el correo vinculado a tu cuenta para recuperar la contraseña.',
  },
  'sec.emailBindInfo': {
    en: 'Bind an email address to enable password recovery and protect your account.',
    'pt-BR': 'Vincule um e-mail para ativar a recuperação de senha e proteger sua conta.',
    es: 'Vincula un correo electrónico para activar la recuperación y proteger tu cuenta.',
  },
  'sec.emailPlaceholder': {
    en: 'adventurer@example.com',
    'pt-BR': 'aventureiro@exemplo.com',
    es: 'aventurero@ejemplo.com',
  },
  'sec.curPassPlaceholder': {
    en: 'Enter current password',
    'pt-BR': 'Digite sua senha atual',
    es: 'Ingresa tu contraseña actual',
  },
  'sec.emailAddrLabel': {
    en: 'Email Address:',
    'pt-BR': 'E-mail:',
    es: 'Correo:',
  },
  'sec.curPassLabel': {
    en: 'Current Password:',
    'pt-BR': 'Senha Atual:',
    es: 'Contraseña Actual:',
  },
  'sec.errEmailInvalid': {
    en: 'Please enter a valid email address.',
    'pt-BR': 'Digite um endereço de e-mail válido.',
    es: 'Ingresa un correo electrónico válido.',
  },
  'sec.errCurPassRequired': {
    en: 'Please enter your current password to confirm.',
    'pt-BR': 'Digite sua senha atual para confirmar.',
    es: 'Ingresa tu contraseña actual para confirmar.',
  },
  'sec.emailUpdating': {
    en: 'Updating email address...',
    'pt-BR': 'Atualizando e-mail...',
    es: 'Actualizando correo...',
  },
  'sec.emailUpdated': {
    en: 'Email address updated successfully.',
    'pt-BR': 'E-mail atualizado com sucesso.',
    es: 'Correo actualizado con éxito.',
  },
  'sec.emailUpdatedChat': {
    en: 'Your account email address has been updated.',
    'pt-BR': 'O e-mail da sua conta foi atualizado.',
    es: 'El correo de tu cuenta ha sido actualizado.',
  },
  'sec.emailUpdateFail': {
    en: 'Could not update email address.',
    'pt-BR': 'Não foi possível atualizar o e-mail.',
    es: 'No se pudo actualizar el correo.',
  },
  'sec.passInfo': {
    en: 'Change your Open OldRune password. Your new password must be at least 4 characters.',
    'pt-BR': 'Altere sua senha do Open OldRune. A nova senha deve ter pelo menos 4 caracteres.',
    es: 'Cambia tu contraseña de Open OldRune. Debe tener al menos 4 caracteres.',
  },
  'sec.passCurPh': {
    en: 'Current password',
    'pt-BR': 'Senha atual',
    es: 'Contraseña actual',
  },
  'sec.passNewPh': {
    en: 'Min 4 characters',
    'pt-BR': 'Mín. 4 caracteres',
    es: 'Mín. 4 caracteres',
  },
  'sec.passConfPh': {
    en: 'Confirm new password',
    'pt-BR': 'Confirmar nova senha',
    es: 'Confirmar nueva contraseña',
  },
  'sec.passCurLabel': { en: 'Current:', 'pt-BR': 'Atual:', es: 'Actual:' },
  'sec.passNewLabel': { en: 'New Password:', 'pt-BR': 'Nova Senha:', es: 'Nueva:' },
  'sec.passConfLabel': { en: 'Confirm:', 'pt-BR': 'Confirmar:', es: 'Confirmar:' },
  'sec.errEnterCurPass': {
    en: 'Please enter your current password.',
    'pt-BR': 'Digite sua senha atual.',
    es: 'Ingresa tu contraseña actual.',
  },
  'sec.errNewPassLen': {
    en: 'New password must be at least 4 characters.',
    'pt-BR': 'A nova senha deve ter pelo menos 4 caracteres.',
    es: 'La nueva contraseña debe tener al menos 4 caracteres.',
  },
  'sec.errNewPassMatch': {
    en: 'New passwords do not match.',
    'pt-BR': 'As novas senhas não coincidem.',
    es: 'Las nuevas contraseñas no coinciden.',
  },
  'sec.passUpdating': {
    en: 'Updating password...',
    'pt-BR': 'Atualizando senha...',
    es: 'Actualizando contraseña...',
  },
  'sec.passChanged': {
    en: 'Password changed successfully!',
    'pt-BR': 'Senha alterada com sucesso!',
    es: '¡Contraseña cambiada con éxito!',
  },
  'sec.passChangedChat': {
    en: 'Your password has been updated.',
    'pt-BR': 'Sua senha foi atualizada.',
    es: 'Tu contraseña ha sido actualizada.',
  },
  'sec.passChangeFail': {
    en: 'Could not change password.',
    'pt-BR': 'Não foi possível alterar a senha.',
    es: 'No se pudo cambiar la contraseña.',
  },
  'sec.sessionsInfo': {
    en: 'Sign out of every browser and device immediately by revoking all active remembered sessions.',
    'pt-BR': 'Desconecte todos os navegadores e dispositivos imediatamente revogando as sessões salvas.',
    es: 'Cierra sesión en todos los navegadores y dispositivos revocando todas las sesiones activas.',
  },
  'sec.logoutAllConfirmPrompt': {
    en: 'Click "{btn}" once more to revoke all remembered browser sessions.',
    'pt-BR': 'Clique em "{btn}" novamente para revogar todas as sessões salvas.',
    es: 'Haz clic en "{btn}" una vez más para revocar todas las sesiones guardadas.',
  },
  'sec.logoutAllBusy': {
    en: 'Revoking sessions across all devices...',
    'pt-BR': 'Revogando sessões em todos os dispositivos...',
    es: 'Revocando sesiones en todos los dispositivos...',
  },
  'sec.logoutAllDone': {
    en: 'Signed out of all devices. Remembered sessions have been revoked.',
    'pt-BR': 'Desconectado de todos os dispositivos. Sessões salvas revogadas.',
    es: 'Sesión cerrada en todos los dispositivos. Sesiones guardadas revocadas.',
  },
  'sec.logoutAllChat': {
    en: 'All remembered device sessions have been signed out.',
    'pt-BR': 'Todas as sessões salvas em dispositivos foram encerradas.',
    es: 'Se cerraron todas las sesiones guardadas en dispositivos.',
  },
  'sec.logoutAllFail': {
    en: 'Could not sign out all devices.',
    'pt-BR': 'Não foi possível desconectar todos os dispositivos.',
    es: 'No se pudo cerrar sesión en todos los dispositivos.',
  },
  'sec.2faBackupWarn': {
    en: 'Two-Factor Authentication is now ENABLED! Save these 8 one-time Backup Recovery Codes in a safe place — they will not be shown again:',
    'pt-BR': 'Autenticação em 2 Fatores ATIVADA! Salve estes 8 códigos de recuperação únicos em local seguro — eles não serão exibidos novamente:',
    es: '¡Autenticación de 2 Factores ACTIVADA! Guarda estos 8 códigos de recuperación en un lugar seguro — no se volverán a mostrar:',
  },
  'sec.copyAllCodes': { en: 'Copy All Codes', 'pt-BR': 'Copiar Códigos', es: 'Copiar Códigos' },
  'sec.savedMyCodes': { en: 'I Saved My Codes', 'pt-BR': 'Já Salvei', es: 'Ya los Guardé' },
  'sec.backupCodesLabel': { en: 'Backup codes', 'pt-BR': 'Códigos de recuperação', es: 'Códigos de recuperación' },
  'sec.2faQrInstr': {
    en: '1. Scan this QR code with Google Authenticator, Authy, 1Password, or Apple Passwords (or enter the key manually).',
    'pt-BR': '1. Escaneie este QR Code com Google Authenticator, Authy, 1Password ou Senhas Apple (ou digite a chave manualmente).',
    es: '1. Escanea este código QR con Google Authenticator, Authy, 1Password o Contraseñas de Apple (o ingresa la clave manualmente).',
  },
  'sec.copyKey': { en: 'Copy Key', 'pt-BR': 'Copiar Chave', es: 'Copiar Clave' },
  'sec.secretKeyLabel': { en: 'Secret key', 'pt-BR': 'Chave secreta', es: 'Clave secreta' },
  'sec.enter6DigitPh': { en: 'Enter 6-digit code', 'pt-BR': 'Código de 6 dígitos', es: 'Código de 6 dígitos' },
  'sec.verifying': { en: 'Verifying...', 'pt-BR': 'Verificando...', es: 'Verificando...' },
  'sec.confirmEnable': { en: 'Confirm & Enable', 'pt-BR': 'Confirmar e Ativar', es: 'Confirmar y Activar' },
  'sec.errEnter6Digit': {
    en: 'Enter the 6-digit code from your authenticator app.',
    'pt-BR': 'Digite o código de 6 dígitos do seu app autenticador.',
    es: 'Ingresa el código de 6 dígitos de tu app autenticadora.',
  },
  'sec.verifyingCode': {
    en: 'Verifying authenticator code...',
    'pt-BR': 'Verificando código do autenticador...',
    es: 'Verificando código del autenticador...',
  },
  'sec.2faEnabledOk': {
    en: 'Two-Factor Authentication enabled!',
    'pt-BR': 'Autenticação em 2 Fatores ativada!',
    es: '¡Autenticación de 2 Factores activada!',
  },
  'sec.2faEnabledChat': {
    en: 'Two-Factor Authentication is now active on your account.',
    'pt-BR': 'A Autenticação em 2 Fatores agora está ativa na sua conta.',
    es: 'La Autenticación de 2 Factores ahora está activa en tu cuenta.',
  },
  'sec.2faInvalidCode': {
    en: 'Invalid authenticator code. Please try again.',
    'pt-BR': 'Código do autenticador inválido. Tente novamente.',
    es: 'Código de autenticador inválido. Intenta de nuevo.',
  },
  'sec.2faDisabledInfo': {
    en: 'Protect your Open OldRune account with RFC 6238 Two-Factor Authentication (TOTP). Works with Google Authenticator, Authy, 1Password, and Apple Passwords.',
    'pt-BR': 'Proteja sua conta Open OldRune com Autenticação em 2 Fatores RFC 6238 (TOTP). Compatível com Google Authenticator, Authy, 1Password e Senhas Apple.',
    es: 'Protege tu cuenta Open OldRune con Autenticación de 2 Factores RFC 6238 (TOTP). Compatible con Google Authenticator, Authy, 1Password y Contraseñas de Apple.',
  },
  'sec.2faGenerating': {
    en: 'Generating secret key & QR code...',
    'pt-BR': 'Gerando chave secreta e QR code...',
    es: 'Generando clave secreta y código QR...',
  },
  'sec.2faSetupFail': {
    en: 'Could not start 2FA setup.',
    'pt-BR': 'Não foi possível iniciar a configuração do 2FA.',
    es: 'No se pudo iniciar la configuración de 2FA.',
  },
  'sec.2faActiveInfo': {
    en: 'Two-Factor Authentication is protecting your account ({count} unused backup codes remaining). To disable 2FA, confirm your password and a valid authenticator or backup code:',
    'pt-BR': 'A Autenticação em 2 Fatores protege sua conta ({count} códigos de recuperação restantes). Para desativar, confirme sua senha e um código válido:',
    es: 'La Autenticación de 2 Factores protege tu cuenta ({count} códigos de recuperación restantes). Para desactivarla, confirma tu contraseña y un código válido:',
  },
  'sec.2faCodePh': {
    en: '6-digit or backup code',
    'pt-BR': '6 dígitos ou recuperação',
    es: '6 dígitos o respaldo',
  },
  'sec.passLabel': { en: 'Password:', 'pt-BR': 'Senha:', es: 'Contraseña:' },
  'sec.2faCodeLabel': { en: '2FA Code:', 'pt-BR': 'Código 2FA:', es: 'Código 2FA:' },
  'sec.errDisableFields': {
    en: 'Please enter both your password and a valid 2FA or backup code.',
    'pt-BR': 'Digite sua senha e um código 2FA ou de recuperação válido.',
    es: 'Ingresa tu contraseña y un código 2FA o de respaldo válido.',
  },
  'sec.2faDisabling': {
    en: 'Disabling Two-Factor Authentication...',
    'pt-BR': 'Desativando Autenticação em 2 Fatores...',
    es: 'Desactivando Autenticación de 2 Factores...',
  },
  'sec.2faDisabledOk': {
    en: 'Two-Factor Authentication disabled.',
    'pt-BR': 'Autenticação em 2 Fatores desativada.',
    es: 'Autenticación de 2 Factores desactivada.',
  },
  'sec.2faDisabledChat': {
    en: 'Two-Factor Authentication has been disabled.',
    'pt-BR': 'A Autenticação em 2 Fatores foi desativada.',
    es: 'La Autenticación de 2 Factores ha sido desactivada.',
  },
  'sec.2faDisableFail': {
    en: 'Could not disable 2FA.',
    'pt-BR': 'Não foi possível desativar o 2FA.',
    es: 'No se pudo desactivar el 2FA.',
  },

  // ---- MakeoverModal ----
  'makeover.design': { en: 'Design', 'pt-BR': 'Estilo', es: 'Diseño' },
  'makeover.colours': { en: 'Colours', 'pt-BR': 'Cores', es: 'Colores' },
  'makeover.headHair': { en: 'Head / Hair', 'pt-BR': 'Cabeça / Cabelo', es: 'Cabeza / Pelo' },
  'makeover.jawBeard': { en: 'Jaw / Beard', 'pt-BR': 'Barba', es: 'Barba' },
  'makeover.feet': { en: 'Feet', 'pt-BR': 'Pés', es: 'Pies' },
  'makeover.randomize': { en: 'Randomize', 'pt-BR': 'Aleatório', es: 'Aleatorio' },
  'makeover.rotate': { en: 'Rotate', 'pt-BR': 'Girar', es: 'Girar' },
  'makeover.male': { en: 'Male', 'pt-BR': 'Masc.', es: 'Masc.' },
  'makeover.female': { en: 'Female', 'pt-BR': 'Fem.', es: 'Fem.' },
  'makeover.none': { en: 'None', 'pt-BR': 'Nenhuma', es: 'Ninguna' },
  'makeover.free': { en: 'Free', 'pt-BR': 'Grátis', es: 'Gratis' },
  'makeover.fee': { en: 'Fee', 'pt-BR': 'Taxa', es: 'Costo' },
  'makeover.facing': { en: 'Facing: {dir}', 'pt-BR': 'Direção: {dir}', es: 'Dirección: {dir}' },
  'makeover.skipTip': {
    en: 'Skip Tutorial Island and go straight to Lumbridge',
    'pt-BR': 'Pular Tutorial Island e ir direto para Lumbridge',
    es: 'Saltar Tutorial Island e ir directo a Lumbridge',
  },
  'makeover.hairShort': { en: 'Short', 'pt-BR': 'Curto', es: 'Corto' },
  'makeover.hairLong': { en: 'Long', 'pt-BR': 'Longo', es: 'Largo' },
  'makeover.hairSpiky': { en: 'Spiky', 'pt-BR': 'Espetado', es: 'Puntiagudo' },
  'makeover.hairPonytail': { en: 'Ponytail', 'pt-BR': 'Rabo', es: 'Coleta' },
  'makeover.hairBald': { en: 'Bald', 'pt-BR': 'Careca', es: 'Calvo' },
  'makeover.beardClean': { en: 'Clean', 'pt-BR': 'Liso', es: 'Afeitado' },
  'makeover.beardFull': { en: 'Full Beard', 'pt-BR': 'Cheia', es: 'Completa' },
  'makeover.beardTrimmed': { en: 'Trimmed', 'pt-BR': 'Aparada', es: 'Recortada' },
  'makeover.torsoTunic': { en: 'Tunic', 'pt-BR': 'Túnica', es: 'Túnica' },
  'makeover.torsoVest': { en: 'Vest', 'pt-BR': 'Colete', es: 'Chaleco' },
  'makeover.torsoShirt': { en: 'Shirt', 'pt-BR': 'Camisa', es: 'Camisa' },
  'makeover.torsoJerkin': { en: 'Jerkin', 'pt-BR': 'Gibão', es: 'Jubón' },
  'makeover.legsTrousers': { en: 'Trousers', 'pt-BR': 'Calça', es: 'Pantalón' },
  'makeover.legsFlared': { en: 'Flared', 'pt-BR': 'Larga', es: 'Ancho' },
  'makeover.legsBreeches': { en: 'Breeches', 'pt-BR': 'Culote', es: 'Calzas' },
  'makeover.legsSkirt': { en: 'Skirt', 'pt-BR': 'Saia', es: 'Falda' },

  // ---- LoginScreen ----
  'login.subtitle': {
    en: 'CLASSIC 3D MMORPG',
    'pt-BR': 'MMORPG 3D CLÁSSICO',
    es: 'MMORPG 3D CLÁSICO',
  },
  'login.chooseOption': {
    en: 'Choose an option below to enter the medieval world of Open OldRune.',
    'pt-BR': 'Escolha uma opção abaixo para entrar no mundo medieval de Open OldRune.',
    es: 'Elige una opción para entrar al mundo medieval de Open OldRune.',
  },
  'login.freeNote': {
    en: 'Free-to-play classic 3D MMORPG with email recovery & optional 2FA security.',
    'pt-BR': 'MMORPG 3D clássico gratuito com recuperação por e-mail e 2FA opcional.',
    es: 'MMORPG 3D clásico gratuito con recuperación por correo y 2FA opcional.',
  },
  'login.enterCreds': {
    en: 'Enter your username & password.',
    'pt-BR': 'Digite seu usuário e senha.',
    es: 'Ingresa tu usuario y contraseña.',
  },
  'login.rememberUser': { en: 'Remember user', 'pt-BR': 'Lembrar usuário', es: 'Recordar usuario' },
  'login.loggingIn': { en: 'Logging in...', 'pt-BR': 'Entrando...', es: 'Entrando...' },
  'login.connecting': { en: 'Connecting...', 'pt-BR': 'Conectando...', es: 'Conectando...' },
  'login.connectingServer': {
    en: 'Connecting to server...',
    'pt-BR': 'Conectando ao servidor...',
    es: 'Conectando al servidor...',
  },
  'login.creatingAccount': {
    en: 'Create New Open OldRune Account',
    'pt-BR': 'Criar Nova Conta Open OldRune',
    es: 'Crear Nueva Cuenta Open OldRune',
  },
  'login.emailLabel': { en: 'Email:', 'pt-BR': 'E-mail:', es: 'Correo:' },
  'login.skipTutorialLong': {
    en: 'Skip Tutorial Island (start in Lumbridge)',
    'pt-BR': 'Pular Tutorial Island (iniciar em Lumbridge)',
    es: 'Saltar Tutorial Island (empezar en Lumbridge)',
  },
  'login.verifying': { en: 'Verifying...', 'pt-BR': 'Verificando...', es: 'Verificando...' },
  'login.accountPrefix': { en: 'Account:', 'pt-BR': 'Conta:', es: 'Cuenta:' },
  'login.recoverSub': {
    en: 'Enter your registered email to receive a password reset link & code.',
    'pt-BR': 'Digite seu e-mail cadastrado para receber um link e código de redefinição.',
    es: 'Ingresa tu correo registrado para recibir un enlace y código de recuperación.',
  },
  'login.haveCode': {
    en: 'Already have a 6-digit reset code? Enter it here',
    'pt-BR': 'Já tem um código de 6 dígitos? Clique aqui',
    es: '¿Ya tienes un código de 6 dígitos? Ingrésalo aquí',
  },
  'login.setNewPass': {
    en: 'Set New Password',
    'pt-BR': 'Definir Nova Senha',
    es: 'Nueva Contraseña',
  },
  'login.resetVerified': {
    en: 'Reset link verified — choose your new password below.',
    'pt-BR': 'Link verificado — escolha sua nova senha abaixo.',
    es: 'Enlace verificado — elige tu nueva contraseña abajo.',
  },
  'login.sending': { en: 'Sending...', 'pt-BR': 'Enviando...', es: 'Enviando...' },
  'login.updating': { en: 'Updating...', 'pt-BR': 'Atualizando...', es: 'Actualizando...' },
  'login.welcomeBack': {
    en: 'Welcome back,',
    'pt-BR': 'Bem-vindo de volta,',
    es: 'Bienvenido de nuevo,',
  },
  'login.lastLogin': { en: 'Last logged in:', 'pt-BR': 'Último login:', es: 'Último acceso:' },
  'login.brandNew': {
    en: 'Welcome to your brand new Open OldRune adventure!',
    'pt-BR': 'Bem-vindo à sua nova aventura no Open OldRune!',
    es: '¡Bienvenido a tu nueva aventura en Open OldRune!',
  },
  'login.guideHeading': {
    en: "Open OldRune — Adventurer's Guide",
    'pt-BR': 'Open OldRune — Guia do Aventureiro',
    es: 'Open OldRune — Guía del Aventurero',
  },
  'login.controlsLabel': { en: 'Controls:', 'pt-BR': 'Controles:', es: 'Controles:' },
  'login.controlsBody': {
    en: 'Left-Click walk/interact · Right-Click Choose Option · Middle-Drag or Arrows rotate camera · Scroll zoom · F1–F12 stone tabs · M World Map · Space continue dialogue',
    'pt-BR': 'Clique Esq. andar/interagir · Clique Dir. Opções · Arrastar/Setas giram câmera · Scroll zoom · F1–F12 abas · M Mapa · Espaço diálogo',
    es: 'Clic Izq. caminar/interactuar · Clic Der. Opciones · Arrastrar/Flechas cámara · Rueda zoom · F1–F12 pestañas · M Mapa · Espacio diálogo',
  },
  'login.musicOn': { en: 'Music: ON', 'pt-BR': 'Música: Lig.', es: 'Música: Sí' },
  'login.musicMuted': { en: 'Music: MUTED', 'pt-BR': 'Música: Desl.', es: 'Música: No' },
  'login.worldPrefix': { en: 'World 1 — Standard', 'pt-BR': 'Mundo 1 — Padrão', es: 'Mundo 1 — Estándar' },
  'login.worldShort': { en: 'W1', 'pt-BR': 'M1', es: 'M1' },
  'login.mobileTip': {
    en: 'Touch-friendly Mobile HUD & touch camera controls',
    'pt-BR': 'Interface Mobile otimizada para toque e controles de câmera',
    es: 'Interfaz Móvil táctil y controles de cámara táctiles',
  },
  'login.desktopTip': {
    en: 'Classic Desktop HUD & mouse controls',
    'pt-BR': 'Interface Desktop clássica com mouse e teclado',
    es: 'Interfaz de Escritorio clásica con ratón y teclado',
  },
  'login.errUnreachable': {
    en: 'Unable to reach server.',
    'pt-BR': 'Não foi possível conectar ao servidor.',
    es: 'No se pudo conectar al servidor.',
  },
  'login.err2faCodeLen': {
    en: 'Enter a valid 6-digit authenticator code or backup recovery code.',
    'pt-BR': 'Digite um código de 6 dígitos ou código de recuperação válido.',
    es: 'Ingresa un código de 6 dígitos o código de recuperación válido.',
  },
  'login.err2faInvalid': {
    en: 'Invalid authenticator code.',
    'pt-BR': 'Código do autenticador inválido.',
    es: 'Código de autenticador inválido.',
  },
  'login.errResetSend': {
    en: 'Could not send reset email.',
    'pt-BR': 'Não foi possível enviar o e-mail de redefinição.',
    es: 'No se pudo enviar el correo de recuperación.',
  },
  'login.resetSentFallback': {
    en: 'If that email is registered, a reset link and code have been sent.',
    'pt-BR': 'Se este e-mail estiver cadastrado, enviamos um link e código de redefinição.',
    es: 'Si ese correo está registrado, enviamos un enlace y código de recuperación.',
  },
  'login.errResetCode': {
    en: 'Please enter your reset code.',
    'pt-BR': 'Digite seu código de redefinição.',
    es: 'Ingresa tu código de recuperación.',
  },
  'login.errResetInvalid': {
    en: 'Reset link or code is invalid or expired.',
    'pt-BR': 'Link ou código de redefinição inválido ou expirado.',
    es: 'El enlace o código es inválido o expiró.',
  },
  'login.resetSuccess': {
    en: 'Password updated! You can now log in.',
    'pt-BR': 'Senha atualizada! Agora você pode entrar.',
    es: '¡Contraseña actualizada! Ya puedes iniciar sesión.',
  },
  'login.errCreateAccount': {
    en: 'Could not create account.',
    'pt-BR': 'Não foi possível criar a conta.',
    es: 'No se pudo crear la cuenta.',
  },
  'login.wikiLabel': { en: 'Wiki', 'pt-BR': 'Wiki', es: 'Wiki' },
} as const;

export type ExtraStringKey = keyof typeof EXTRA_STRINGS;

export function tExtra(
  key: ExtraStringKey,
  params?: Record<string, string | number>
): string {
  const lang = getLang();
  const entry = EXTRA_STRINGS[key];
  let out: string = entry[lang] ?? entry.en;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

const KNOWN_AUTH_ERRORS: ReadonlyArray<{
  match: RegExp;
  'pt-BR': string;
  es: string;
}> = [
  {
    match: /^invalid username or password\.?$/i,
    'pt-BR': 'Usuário ou senha inválidos.',
    es: 'Usuario o contraseña incorrectos.',
  },
  {
    match: /^username already taken\.?$/i,
    'pt-BR': 'Nome de usuário já está em uso.',
    es: 'El nombre de usuario ya está en uso.',
  },
  {
    match: /^email (?:address )?is already registered\.?$/i,
    'pt-BR': 'Este e-mail já está cadastrado.',
    es: 'Este correo electrónico ya está registrado.',
  },
  {
    match: /^current password is incorrect\.?$/i,
    'pt-BR': 'A senha atual está incorreta.',
    es: 'La contraseña actual es incorrecta.',
  },
  {
    match: /^invalid (?:authenticator|2fa|totp) code\.?$/i,
    'pt-BR': 'Código de autenticação inválido.',
    es: 'Código de autenticación inválido.',
  },
  {
    match: /^too many (?:failed )?(?:login )?attempts/i,
    'pt-BR': 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.',
    es: 'Demasiados intentos. Espera unos minutos antes de reintentar.',
  },
  {
    match: /^invalid or expired (?:reset )?(?:token|code)/i,
    'pt-BR': 'Link ou código de redefinição inválido ou expirado.',
    es: 'Enlace o código inválido o expirado.',
  },
  {
    match: /^username must be 3-16 characters/i,
    'pt-BR': 'O usuário deve ter entre 3 e 16 caracteres.',
    es: 'El usuario debe tener entre 3 y 16 caracteres.',
  },
  {
    match: /^password must be at least 4 characters/i,
    'pt-BR': 'A senha deve ter pelo menos 4 caracteres.',
    es: 'La contraseña debe tener al menos 4 caracteres.',
  },
  {
    match: /^enter your 6-digit authenticator code/i,
    'pt-BR': 'Digite o código de 6 dígitos do seu autenticador ou código de recuperação.',
    es: 'Ingresa tu código de 6 dígitos del autenticador o código de respaldo.',
  },
];

export function localizeAuthError(
  rawError: string | undefined,
  fallbackKey: ExtraStringKey
): string {
  const lang = getLang();
  const trimmed = rawError?.trim();
  if (!trimmed) return tExtra(fallbackKey);
  if (lang === 'en') return trimmed;
  for (const rule of KNOWN_AUTH_ERRORS) {
    if (rule.match.test(trimmed)) {
      return rule[lang];
    }
  }
  return trimmed;
}

// Extended context-menu verb translations covering verbs not yet in shared/i18n.ts
const EXTRA_CONTEXT_VERBS: Record<string, Record<SupportedLang, string>> = {
  'look north': { en: 'Look North', 'pt-BR': 'Olhar Norte', es: 'Mirar Norte' },
  'look east': { en: 'Look East', 'pt-BR': 'Olhar Leste', es: 'Mirar Este' },
  'look south': { en: 'Look South', 'pt-BR': 'Olhar Sul', es: 'Mirar Sur' },
  'look west': { en: 'Look West', 'pt-BR': 'Olhar Oeste', es: 'Mirar Oeste' },
  hide: { en: 'Hide', 'pt-BR': 'Ocultar', es: 'Ocultar' },
  show: { en: 'Show', 'pt-BR': 'Mostrar', es: 'Mostrar' },
  reset: { en: 'Reset', 'pt-BR': 'Redefinir', es: 'Reiniciar' },
  cure: { en: 'Cure', 'pt-BR': 'Curar', es: 'Curar' },
  activate: { en: 'Activate', 'pt-BR': 'Ativar', es: 'Activar' },
  deactivate: { en: 'Deactivate', 'pt-BR': 'Desativar', es: 'Desactivar' },
  setup: { en: 'Setup', 'pt-BR': 'Configurar', es: 'Configurar' },
  toggle: { en: 'Toggle', 'pt-BR': 'Alternar', es: 'Alternar' },
  view: { en: 'View', 'pt-BR': 'Ver', es: 'Ver' },
  calculate: { en: 'Calculate', 'pt-BR': 'Calcular', es: 'Calcular' },
  helper: { en: 'Helper', 'pt-BR': 'Guia', es: 'Guía' },
  'offer on ge': { en: 'Offer on GE', 'pt-BR': 'Ofertar no GE', es: 'Ofertar en GE' },
  autocast: { en: 'Autocast', 'pt-BR': 'Lançar auto', es: 'Lanzar auto' },
  'clear autocast': { en: 'Clear Autocast', 'pt-BR': 'Limpar auto', es: 'Quitar auto' },
  message: { en: 'Message', 'pt-BR': 'Mensagem', es: 'Mensaje' },
  delete: { en: 'Delete', 'pt-BR': 'Remover', es: 'Eliminar' },
  perform: { en: 'Perform', 'pt-BR': 'Executar', es: 'Hacer' },
  release: { en: 'Release', 'pt-BR': 'Soltar', es: 'Soltar' },
  'look-through': { en: 'Look-through', 'pt-BR': 'Espiar por', es: 'Mirar por' },
  'drink-from': { en: 'Drink-from', 'pt-BR': 'Beber de', es: 'Beber de' },
  board: { en: 'Board', 'pt-BR': 'Embarcar', es: 'Abordar' },
  sail: { en: 'Sail', 'pt-BR': 'Navegar', es: 'Navegar' },
  'pick-up': { en: 'Pick-up', 'pt-BR': 'Pegar', es: 'Recoger' },
  'pick up': { en: 'Pick up', 'pt-BR': 'Pegar', es: 'Recoger' },
  'add friend': { en: 'Add friend', 'pt-BR': 'Adicionar amigo', es: 'Añadir amigo' },
  'remove friend': { en: 'Remove friend', 'pt-BR': 'Remover amigo', es: 'Quitar amigo' },
  'add ignore': { en: 'Add ignore', 'pt-BR': 'Ignorar', es: 'Ignorar' },
  'remove ignore': { en: 'Remove ignore', 'pt-BR': 'Desbloquear', es: 'Desbloquear' },
  report: { en: 'Report', 'pt-BR': 'Denunciar', es: 'Reportar' },
  'withdraw-all-but-1': { en: 'Withdraw-All-but-1', 'pt-BR': 'Sacar-Tudo-menos-1', es: 'Retirar-Todo-menos-1' },
  'withdraw-all-but-one': { en: 'Withdraw-All-but-1', 'pt-BR': 'Sacar-Tudo-menos-1', es: 'Retirar-Todo-menos-1' },
  'deposit-all': { en: 'Deposit-All', 'pt-BR': 'Depositar-Tudo', es: 'Depositar-Todo' },
  'withdraw-all': { en: 'Withdraw-All', 'pt-BR': 'Sacar-Tudo', es: 'Retirar-Todo' },
  'offer-all': { en: 'Offer-All', 'pt-BR': 'Ofertar-Tudo', es: 'Ofrecer-Todo' },
  'remove-all': { en: 'Remove-All', 'pt-BR': 'Remover-Tudo', es: 'Quitar-Todo' },
  'set destination': { en: 'Set destination', 'pt-BR': 'Definir destino', es: 'Fijar destino' },
  'clear path': { en: 'Clear path', 'pt-BR': 'Limpar rota', es: 'Borrar ruta' },
  'walk here': { en: 'Walk here', 'pt-BR': 'Andar aqui', es: 'Caminar aquí' },
  cancel: { en: 'Cancel', 'pt-BR': 'Cancelar', es: 'Cancelar' },
};

const CRAFT_PREFIX_VERBS: Record<string, Record<SupportedLang, string>> = {
  smith: { en: 'Smith', 'pt-BR': 'Forjar', es: 'Forjar' },
  smelt: { en: 'Smelt', 'pt-BR': 'Fundir', es: 'Fundir' },
  cook: { en: 'Cook', 'pt-BR': 'Cozinhar', es: 'Cocinar' },
  make: { en: 'Make', 'pt-BR': 'Fazer', es: 'Hacer' },
  craft: { en: 'Craft', 'pt-BR': 'Criar', es: 'Fabricar' },
  fletch: { en: 'Fletch', 'pt-BR': 'Entalhar', es: 'Tallar' },
  buy: { en: 'Buy', 'pt-BR': 'Comprar', es: 'Comprar' },
  sell: { en: 'Sell', 'pt-BR': 'Vender', es: 'Vender' },
};

export function localizeContextVerb(verb: string): string {
  const lang = getLang();
  const trimmed = verb.trim();
  if (!trimmed || lang === 'en') return trimmed;

  const lower = trimmed.toLowerCase();
  const exactExtra = EXTRA_CONTEXT_VERBS[lower];
  if (exactExtra) return exactExtra[lang];

  const base = tAction(trimmed);
  if (base !== trimmed) return base;

  // Compound quantity verbs: Offer-N / Remove-N / Deposit-N / Withdraw-N
  const dashQty = /^(Offer|Remove|Deposit|Withdraw|Buy|Sell)[-\s](\d+|X|All)$/i.exec(trimmed);
  if (dashQty) {
    const rawOp = dashQty[1].toLowerCase();
    const rawQty = dashQty[2];
    const qty =
      rawQty.toLowerCase() === 'all' ? (lang === 'pt-BR' ? 'Tudo' : 'Todo') : rawQty;
    const sep = trimmed.includes('-') ? '-' : ' ';
    const opMap: Record<string, Record<SupportedLang, string>> = {
      offer: { en: 'Offer', 'pt-BR': 'Ofertar', es: 'Ofrecer' },
      remove: { en: 'Remove', 'pt-BR': 'Remover', es: 'Quitar' },
      deposit: { en: 'Deposit', 'pt-BR': 'Depositar', es: 'Depositar' },
      withdraw: { en: 'Withdraw', 'pt-BR': 'Sacar', es: 'Retirar' },
      buy: { en: 'Buy', 'pt-BR': 'Comprar', es: 'Comprar' },
      sell: { en: 'Sell', 'pt-BR': 'Vender', es: 'Vender' },
    };
    const localizedOp = opMap[rawOp]?.[lang];
    if (localizedOp) return `${localizedOp}${sep}${qty}`;
  }

  // Smith 1 / Smelt 5 / Cook 10 / Make X / Craft All / Fletch 10
  const craftQty = /^(Smith|Smelt|Cook|Make|Craft|Fletch)\s+(\d+|X|All)$/i.exec(trimmed);
  if (craftQty) {
    const op = CRAFT_PREFIX_VERBS[craftQty[1].toLowerCase()]?.[lang];
    const qty =
      craftQty[2].toLowerCase() === 'all' ? (lang === 'pt-BR' ? 'Tudo' : 'Todo') : craftQty[2];
    if (op) return `${op} ${qty}`;
  }

  return trimmed;
}

// UI-only non-world target names (ONLY applied when targetKind === 'none', NEVER for NPCs/Items/Places!)
const UI_TARGET_NAMES: Record<string, Record<SupportedLang, string>> = {
  'xp drops': { en: 'XP drops', 'pt-BR': 'ganhos de XP', es: 'ganancias de XP' },
  'world map': { en: 'World Map', 'pt-BR': 'Mapa-Múndi', es: 'Mapa del Mundo' },
  poison: { en: 'Poison', 'pt-BR': 'Veneno', es: 'Veneno' },
  'quick-prayers': { en: 'Quick-prayers', 'pt-BR': 'Orações rápidas', es: 'Oraciones rápidas' },
  run: { en: 'Run', 'pt-BR': 'Corrida', es: 'Correr' },
  'special attack': { en: 'Special Attack', 'pt-BR': 'Ataque Especial', es: 'Ataque Especial' },
};

export function localizeUiTargetName(targetName: string): string {
  const lang = getLang();
  if (lang === 'en') return targetName;
  const hit = UI_TARGET_NAMES[targetName.trim().toLowerCase()];
  return hit ? hit[lang] : targetName;
}
