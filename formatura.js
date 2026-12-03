
/* ========================================
   CONFIGURAÇÃO SUPABASE
======================================== */

const SUPABASE_URL = 'https://igcihfkmsbbigdbcvimh.supabase.co';

const SUPABASE_KEY = 'sb_publishable_4JDrBkeSY_kb2Gc8H79WLg_lv4UZgAK';

const ADMIN_UID = '0e3ff64a-7c9e-4d11-b9e5-14a3c6d8464a';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const TOKEN_KEY = 'mathias_guest_token';

const $ = (id) => document.getElementById(id);

/* ========================================
   TOKEN DO CONVIDADO
======================================== */

let guestToken = localStorage.getItem(TOKEN_KEY);

if (!guestToken) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  guestToken = Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

  localStorage.setItem(TOKEN_KEY, guestToken);
}

/* ========================================
   MENSAGENS
======================================== */

function showMessage(element, message, type = 'error') {
  if (!element) return;

  element.textContent = message;
  element.dataset.type = type;
}

/* ========================================
   ALTERNAR TELAS
======================================== */

function showRegistration() {
  $('registration-view').hidden = false;
  $('already-registered').hidden = true;
  $('success-view').hidden = true;
}

function showAlreadyRegistered(name) {
  $('registration-view').hidden = true;
  $('already-registered').hidden = false;
  $('success-view').hidden = true;

  $('registered-name').textContent =
    `Inscrição encontrada para: ${name}`;
}

function showSuccess() {
  $('registration-view').hidden = true;
  $('already-registered').hidden = true;
  $('success-view').hidden = false;
}

/* ========================================
   VERIFICAR INSCRIÇÃO
======================================== */

async function checkRegistration() {
  try {
    const { data, error } = await supabaseClient.rpc(
      'get_registration',
      {
        p_token: guestToken
      }
    );

    if (error) throw error;

    if (data && data.registered && data.name) {
      showAlreadyRegistered(data.name);
    } else if (data && data.name) {
      // Compatibilidade com a versão antiga da função SQL
      showAlreadyRegistered(data.name);
    } else {
      showRegistration();
    }

  } catch (error) {
    console.error('Erro ao verificar inscrição:', error);

    showMessage(
      $('form-message'),
      'Não foi possível verificar sua inscrição. Atualize a página.'
    );

    showRegistration();
  }
}

/* ========================================
   CADASTRAR CONVIDADO
======================================== */

$('registration-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  const name = $('guest-name').value.trim();
  const button = $('submit-button');
  const message = $('form-message');

  if (name.length < 3 || name.length > 90) {
    showMessage(
      message,
      'Digite um nome entre 3 e 90 caracteres.'
    );
    return;
  }

  button.disabled = true;
  button.textContent = 'Confirmando...';

  try {
    const { data, error } = await supabaseClient.rpc(
      'register_guest',
      {
        p_name: name,
        p_token: guestToken
      }
    );

    if (error) throw error;

    if (!data || data.success !== true) {
      throw new Error(
        data?.error || 'Não foi possível confirmar sua presença.'
      );
    }

    showSuccess();

  } catch (error) {
    console.error('Erro ao cadastrar:', error);

    showMessage(
      message,
      error.message || 'Não foi possível confirmar. Tente novamente.'
    );

  } finally {
    button.disabled = false;
    button.textContent = 'Confirmar presença ✦';
  }
});

/* ========================================
   CANCELAR INSCRIÇÃO
======================================== */

$('cancel-registration').addEventListener('click', async () => {
  const button = $('cancel-registration');
  const message = $('cancel-message');

  const confirmed = confirm(
    'Tem certeza de que deseja cancelar sua inscrição?'
  );

  if (!confirmed) return;

  button.disabled = true;
  button.textContent = 'Cancelando...';

  try {
    const { data, error } = await supabaseClient.rpc(
      'cancel_registration',
      {
        p_token: guestToken
      }
    );

    if (error) throw error;

    // A função SQL retorna JSON com success: true ou false.
    if (!data || data.success !== true) {
      throw new Error(
        'Não foi possível cancelar. Verifique se existe uma inscrição confirmada.'
      );
    }

    $('guest-name').value = '';

    showRegistration();

    showMessage(
      $('form-message'),
      'Sua inscrição foi cancelada com sucesso.',
      'success'
    );

  } catch (error) {
    console.error('Erro ao cancelar:', error);

    showMessage(
      message,
      error.message || 'Erro ao cancelar inscrição.'
    );

  } finally {
    button.disabled = false;
    button.textContent = 'Cancelar minha inscrição';
  }
});

/* ========================================
   MODAL ADMINISTRATIVO
======================================== */

function openAdminModal() {
  $('admin-modal').hidden = false;
}

function closeAdminModal() {
  $('admin-modal').hidden = true;
}

$('open-admin').addEventListener('click', openAdminModal);

$('close-admin').addEventListener('click', closeAdminModal);

$('admin-modal').addEventListener('click', (event) => {
  if (event.target === $('admin-modal')) {
    closeAdminModal();
  }
});

/* ========================================
   LOGIN ADMINISTRADOR
======================================== */

$('admin-login-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  const email = $('admin-email').value.trim();
  const password = $('admin-password').value;

  const button = $('admin-login-form').querySelector('button');
  const message = $('admin-login-message');

  button.disabled = true;
  button.textContent = 'Entrando...';

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    if (!data.user || data.user.id !== ADMIN_UID) {
      await supabaseClient.auth.signOut();

      throw new Error(
        'Esta conta não tem permissão de administrador.'
      );
    }

    $('admin-login').hidden = true;
    $('admin-dashboard').hidden = false;

    await loadGuests();

  } catch (error) {
    console.error('Erro no login:', error);

    showMessage(
      message,
      error.message || 'Não foi possível entrar.'
    );

  } finally {
    button.disabled = false;
    button.textContent = 'Entrar';
  }
});

/* ========================================
   CARREGAR CONVIDADOS CONFIRMADOS
======================================== */

async function loadGuests() {
  const list = $('guest-list');
  const count = $('guest-count');

  list.innerHTML = '<p>Carregando convidados...</p>';

  try {
    // Confirmar que existe uma sessão administrativa
    const { data: sessionData, error: sessionError } =
      await supabaseClient.auth.getSession();

    if (sessionError) throw sessionError;

    if (
      !sessionData.session ||
      sessionData.session.user.id !== ADMIN_UID
    ) {
      throw new Error('Sessão administrativa inválida.');
    }

    const { data, error } = await supabaseClient
      .from('guest_registrations')
      .select('name, created_at, status')
      .eq('status', 'confirmed')
      .order('created_at', { ascending: false });

    if (error) throw error;

    count.textContent =
      `Total de convidados: ${data.length}`;

    list.innerHTML = '';

    if (!data.length) {
      list.innerHTML =
        '<p>Nenhum convidado confirmado ainda.</p>';

      return;
    }

    data.forEach((guest) => {
      const item = document.createElement('div');
      item.className = 'guest-item';

      const name = document.createElement('strong');
      name.textContent = guest.name;

      const date = document.createElement('span');

      date.textContent = guest.created_at
        ? new Date(guest.created_at).toLocaleString('pt-BR')
        : 'Data não disponível';

      item.appendChild(name);
      item.appendChild(date);

      list.appendChild(item);
    });

  } catch (error) {
    console.error('Erro ao carregar convidados:', error);

    count.textContent = 'Erro ao carregar convidados';

    list.textContent =
      error.message || 'Não foi possível carregar a lista.';
  }
}

/* ========================================
   SAIR DO ADMINISTRADOR
======================================== */

$('admin-logout').addEventListener('click', async () => {
  try {
    await supabaseClient.auth.signOut();

    $('admin-dashboard').hidden = true;
    $('admin-login').hidden = false;

    $('admin-login-form').reset();

    $('admin-login-message').textContent = '';

  } catch (error) {
    console.error('Erro ao sair:', error);
  }
});

/* ========================================
   CONTAGEM REGRESSIVA
======================================== */

function updateCountdown() {
  const eventDate = new Date('2026-12-16T18:00:00-03:00');
  const now = new Date();

  const difference = eventDate.getTime() - now.getTime();

  if (difference <= 0) {
    $('countdown').innerHTML =
      '<h3>O grande dia chegou! ✨</h3>';

    return;
  }

  const days = Math.floor(
    difference / (1000 * 60 * 60 * 24)
  );

  const hours = Math.floor(
    (difference / (1000 * 60 * 60)) % 24
  );

  const minutes = Math.floor(
    (difference / (1000 * 60)) % 60
  );

  const seconds = Math.floor(
    (difference / 1000) % 60
  );

  $('days').textContent = String(days).padStart(2, '0');
  $('hours').textContent = String(hours).padStart(2, '0');
  $('minutes').textContent = String(minutes).padStart(2, '0');
  $('seconds').textContent = String(seconds).padStart(2, '0');
}

/* ========================================
   INICIALIZAÇÃO
======================================== */

async function initialize() {
  updateCountdown();

  setInterval(updateCountdown, 1000);

  await checkRegistration();

  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    console.error('Erro ao verificar sessão:', error);
    return;
  }

  if (data.session && data.session.user.id === ADMIN_UID) {
    $('admin-login').hidden = true;
    $('admin-dashboard').hidden = false;

    await loadGuests();
  }
}

initialize();
