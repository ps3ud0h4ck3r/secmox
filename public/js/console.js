// The platform console: god mode. Owner (and, for a subset, developer/business)
// create tenants and accounts, hand out roles, and view the portal as anyone.
// The APIs enforce who may do what; this page just drives them.

import { $, api, say } from './common.js';

let me = null;
let orgs = [];

/* ----------------------------------------------------------- tabs */

function showPane(name) {
  for (const btn of document.querySelectorAll('.con-tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.pane === name));
  }
  for (const pane of document.querySelectorAll('.con-pane')) {
    pane.hidden = pane.id !== `pane-${name}`;
  }
  if (name === 'overview') loadOverview();
  if (name === 'tenants') loadTenants();
  if (name === 'users') loadUsers();
  if (name === 'log') loadLog();
}

document.querySelector('.con-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pane]');
  if (btn) showPane(btn.dataset.pane);
});

/* ------------------------------------------------------- overview */

const STAT_FIELDS = [
  ['users', 'Accounts'],
  ['plain', 'Plain users'],
  ['owners', 'Owners'],
  ['developers', 'Developers'],
  ['business', 'Business'],
  ['attempts', 'Question attempts'],
  ['scenario_attempts', 'Scenario attempts'],
  ['lab_attempts', 'Lab attempts'],
  ['questions', 'Questions'],
  ['labs', 'Labs'],
  ['scenarios', 'Scenarios'],
];

async function loadOverview() {
  const box = $('conStats');
  box.textContent = 'Loading.';
  try {
    const { overview } = await api('/api/console/overview');
    box.replaceChildren(
      ...STAT_FIELDS.map(([key, label]) => {
        const tile = document.createElement('div');
        tile.className = 'con-stat';
        const n = document.createElement('span');
        n.className = 'con-stat-n';
        n.textContent = String(overview?.[key] ?? 0);
        const l = document.createElement('span');
        l.className = 'con-stat-l';
        l.textContent = label;
        tile.append(n, l);
        return tile;
      }),
    );
  } catch (err) {
    box.textContent = err.message;
  }
}

/* -------------------------------------------------------- tenants */

async function loadTenants() {
  const list = $('orgList');
  list.textContent = 'Loading.';
  try {
    const res = await api('/api/console/orgs');
    orgs = res.orgs || [];
    fillOrgSelect();
    if (!orgs.length) {
      list.textContent = 'No tenants yet. Create one above.';
      return;
    }
    list.replaceChildren(...orgs.map(orgCard));
  } catch (err) {
    list.textContent = err.message;
  }
}

function fillOrgSelect() {
  const sel = $('newOrg');
  const current = sel.value;
  sel.replaceChildren();
  const none = document.createElement('option');
  none.value = '';
  none.textContent = 'No tenant';
  sel.append(none);
  for (const o of orgs) {
    const opt = document.createElement('option');
    opt.value = o.id;
    opt.textContent = o.name + (o.is_sandbox ? ' (sandbox)' : '');
    sel.append(opt);
  }
  sel.value = current;
}

function orgCard(o) {
  const card = document.createElement('div');
  card.className = 'con-card';

  const head = document.createElement('div');
  head.className = 'con-card-head';
  const title = document.createElement('h3');
  title.textContent = o.name;
  const tags = document.createElement('span');
  tags.className = 'con-card-tags';
  tags.textContent = `${o.members} member${o.members === 1 ? '' : 's'}` + (o.is_sandbox ? ' · sandbox' : '');
  head.append(title, tags);

  const roster = document.createElement('div');
  roster.className = 'con-roster';
  roster.hidden = true;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'inf ghost small';
  toggle.textContent = 'Show people';
  toggle.addEventListener('click', async () => {
    if (!roster.hidden) {
      roster.hidden = true;
      toggle.textContent = 'Show people';
      return;
    }
    roster.hidden = false;
    toggle.textContent = 'Hide people';
    await loadRoster(o.id, roster);
  });

  head.append(toggle);
  card.append(head, subdomainRow(o), roster);
  return card;
}

// The tenant's address, <slug>.secmox.com: a link while it is on, with Change
// and Turn off / Turn on. Changing it moves the address at once.
function subdomainRow(o) {
  const row = document.createElement('div');
  row.className = 'con-sub';
  const msg = document.createElement('p');
  msg.className = 'msg';

  const view = () => {
    row.replaceChildren();
    const addr = `${o.slug}.secmox.com`;
    if (o.subdomain_on) {
      const a = document.createElement('a');
      a.href = `https://${addr}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.className = 'con-sub-link';
      a.textContent = addr;
      row.append(a);
    } else {
      const off = document.createElement('span');
      off.className = 'con-sub-off';
      off.textContent = `${addr} (off)`;
      row.append(off);
    }
    const change = button('Change', () => edit());
    const flip = button(o.subdomain_on ? 'Turn off' : 'Turn on', () => save({ on: !o.subdomain_on }));
    row.append(change, flip, msg);
  };

  const edit = () => {
    row.replaceChildren();
    const field = document.createElement('div');
    field.className = 'con-sub-field';
    const input = document.createElement('input');
    input.value = o.slug;
    input.setAttribute('aria-label', `New subdomain for ${o.name}`);
    input.spellcheck = false;
    const suffix = document.createElement('span');
    suffix.className = 'con-sub-suffix';
    suffix.textContent = '.secmox.com';
    field.append(input, suffix);
    const ok = button('Save', () => save({ subdomain: input.value.trim().toLowerCase() }));
    const cancel = button('Cancel', () => view());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') ok.click();
      if (e.key === 'Escape') cancel.click();
    });
    row.append(field, ok, cancel, msg);
    input.focus();
  };

  const save = async (patch) => {
    try {
      const out = await api(`/api/console/orgs/${o.id}/subdomain`, { method: 'POST', body: JSON.stringify(patch) });
      o.slug = out.slug;
      o.subdomain_on = out.subdomain_on;
      view();
      say(msg, 'Saved. Live now.', 'ok');
    } catch (err) {
      say(msg, err.message, 'err');
    }
  };

  view();
  return row;
}

function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'inf ghost small';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

async function loadRoster(orgId, into) {
  into.textContent = 'Loading.';
  try {
    const { members } = await api(`/api/console/orgs/${orgId}/members`);
    if (!members.length) {
      into.textContent = 'Nobody here yet. Add someone from the Users tab, or create an account attached to this tenant.';
      return;
    }
    into.replaceChildren(
      ...members.map((m) => {
        const row = document.createElement('div');
        row.className = 'con-person';
        const who = document.createElement('div');
        who.className = 'con-person-who';
        const email = document.createElement('span');
        email.className = 'con-person-email';
        email.textContent = m.email;
        const role = document.createElement('span');
        role.className = 'con-role-pill r-' + m.role;
        role.textContent = m.role.replace('_', ' ');
        who.append(email, role);
        const view = document.createElement('button');
        view.type = 'button';
        view.className = 'inf ghost small';
        view.textContent = 'View as';
        view.addEventListener('click', () => viewAs(m.id, m.email));
        row.append(who, view);
        return row;
      }),
    );
  } catch (err) {
    into.textContent = err.message;
  }
}

// The subdomain follows the name until the owner types one of their own.
let subTouched = false;
let subCheckTimer = null;
const subFromName = (name) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function checkSub() {
  clearTimeout(subCheckTimer);
  const s = $('orgSub').value.trim().toLowerCase();
  const status = $('orgSubStatus');
  status.className = 'con-sub-status';
  if (!s) {
    status.textContent = '';
    return;
  }
  status.textContent = 'checking';
  subCheckTimer = setTimeout(async () => {
    try {
      const out = await api(`/api/console/subdomain-check?s=${encodeURIComponent(s)}`);
      if ($('orgSub').value.trim().toLowerCase() !== s) return;
      status.textContent = out.ok ? `${s}.secmox.com is free` : out.reason;
      status.classList.add(out.ok ? 'is-ok' : 'is-bad');
    } catch (err) {
      status.textContent = err.message;
      status.classList.add('is-bad');
    }
  }, 300);
}

$('orgName').addEventListener('input', () => {
  if (subTouched) return;
  $('orgSub').value = subFromName($('orgName').value);
  checkSub();
});
$('orgSub').addEventListener('input', () => {
  subTouched = $('orgSub').value.trim() !== '';
  checkSub();
});

$('orgForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('orgName').value.trim();
  if (name.length < 2) return say($('orgMsg'), 'Give the tenant a name.', 'err');
  $('orgCreate').disabled = true;
  try {
    await api('/api/console/orgs', {
      method: 'POST',
      body: JSON.stringify({
        name,
        is_sandbox: $('orgSandbox').checked,
        subdomain: $('orgSub').value.trim().toLowerCase(),
      }),
    });
    $('orgName').value = '';
    $('orgSandbox').checked = false;
    $('orgSub').value = '';
    $('orgSubStatus').textContent = '';
    subTouched = false;
    say($('orgMsg'), `Created ${name}. Its address is live now.`, 'ok');
    await loadTenants();
  } catch (err) {
    say($('orgMsg'), err.message, 'err');
  }
  $('orgCreate').disabled = false;
});

/* ---------------------------------------------------------- users */

let userSearchTimer = null;

async function loadUsers() {
  const list = $('userList');
  const q = $('userSearch').value.trim();
  list.textContent = 'Loading.';
  try {
    const { users, capped } = await api('/api/console/users' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (!users.length) {
      list.textContent = 'No accounts match.';
      return;
    }
    list.replaceChildren(...users.map(userRow));
    say($('userMsg'), capped ? 'Showing the first 200. Narrow with search.' : '');
  } catch (err) {
    list.textContent = err.message;
  }
}

function userRow(u) {
  const row = document.createElement('div');
  row.className = 'con-person';

  const who = document.createElement('div');
  who.className = 'con-person-who';
  const email = document.createElement('span');
  email.className = 'con-person-email';
  email.textContent = u.email;
  const stat = document.createElement('span');
  stat.className = 'con-person-stat';
  stat.textContent = `${u.attempts} attempts${u.platform_role ? ' · ' + u.platform_role : ''}`;
  who.append(email, stat);

  const actions = document.createElement('div');
  actions.className = 'con-person-actions';

  const roleSel = document.createElement('select');
  roleSel.className = 'con-role-select';
  roleSel.setAttribute('aria-label', `Platform role for ${u.email}`);
  for (const [val, label] of [['', 'Plain user'], ['developer', 'Developer'], ['business', 'Business'], ['owner', 'Owner']]) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    if ((u.platform_role || '') === val) opt.selected = true;
    roleSel.append(opt);
  }
  roleSel.addEventListener('change', async () => {
    roleSel.disabled = true;
    try {
      await api(`/api/console/users/${u.id}/role`, {
        method: 'POST',
        body: JSON.stringify({ platform_role: roleSel.value || null }),
      });
      u.platform_role = roleSel.value || null;
      stat.textContent = `${u.attempts} attempts${u.platform_role ? ' · ' + u.platform_role : ''}`;
    } catch (err) {
      say($('userMsg'), err.message, 'err');
      roleSel.value = u.platform_role || '';
    }
    roleSel.disabled = false;
  });

  const view = document.createElement('button');
  view.type = 'button';
  view.className = 'inf ghost small';
  view.textContent = 'View as';
  view.addEventListener('click', () => viewAs(u.id, u.email));

  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'inf ghost small';
  edit.textContent = 'Edit';

  actions.append(roleSel, view, edit);

  // Inline manage panel: rename email, set a new password, delete the account.
  // Hidden until Edit is pressed.
  const panel = document.createElement('div');
  panel.className = 'con-person-edit';
  panel.hidden = true;
  edit.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
  });

  // Rename (change login email).
  const r1 = document.createElement('div');
  r1.className = 'con-edit-row';
  const emailIn = document.createElement('input');
  emailIn.type = 'email';
  emailIn.className = 'con-edit-input';
  emailIn.value = u.email;
  emailIn.setAttribute('aria-label', `New email for ${u.email}`);
  const rename = document.createElement('button');
  rename.type = 'button';
  rename.className = 'inf ghost small';
  rename.textContent = 'Rename';
  rename.addEventListener('click', async () => {
    const v = emailIn.value.trim();
    if (!v) return;
    rename.disabled = true;
    try {
      await api(`/api/console/users/${u.id}/email`, {
        method: 'POST',
        body: JSON.stringify({ email: v }),
      });
      u.email = v;
      email.textContent = v;
      say($('userMsg'), `Renamed to ${v}.`, 'ok');
    } catch (err) {
      say($('userMsg'), err.message, 'err');
    }
    rename.disabled = false;
  });
  r1.append(emailIn, rename);

  // Set a new password (revokes their sessions server-side).
  const r2 = document.createElement('div');
  r2.className = 'con-edit-row';
  const passIn = document.createElement('input');
  passIn.type = 'password';
  passIn.className = 'con-edit-input';
  passIn.placeholder = 'new password (min 10)';
  passIn.autocomplete = 'new-password';
  passIn.setAttribute('aria-label', `New password for ${u.email}`);
  const setPass = document.createElement('button');
  setPass.type = 'button';
  setPass.className = 'inf ghost small';
  setPass.textContent = 'Set password';
  setPass.addEventListener('click', async () => {
    const v = passIn.value;
    if (v.length < 10) return say($('userMsg'), 'Password needs at least 10 characters.', 'err');
    setPass.disabled = true;
    try {
      await api(`/api/console/users/${u.id}/password`, {
        method: 'POST',
        body: JSON.stringify({ password: v }),
      });
      passIn.value = '';
      say($('userMsg'), `Password updated for ${u.email}; their existing sessions were signed out.`, 'ok');
    } catch (err) {
      say($('userMsg'), err.message, 'err');
    }
    setPass.disabled = false;
  });
  r2.append(passIn, setPass);

  // Delete the account (two clicks to confirm, so it is never a single misclick).
  const r3 = document.createElement('div');
  r3.className = 'con-edit-row';
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'inf ghost small con-danger';
  del.textContent = 'Delete account';
  let armed = false;
  let armTimer = null;
  del.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      del.textContent = 'Click again to confirm';
      armTimer = setTimeout(() => {
        armed = false;
        del.textContent = 'Delete account';
      }, 4000);
      return;
    }
    clearTimeout(armTimer);
    armed = false;
    del.disabled = true;
    try {
      await api(`/api/console/users/${u.id}`, { method: 'DELETE' });
      say($('userMsg'), `Deleted ${u.email}.`, 'ok');
      row.remove();
    } catch (err) {
      say($('userMsg'), err.message, 'err');
      del.disabled = false;
      del.textContent = 'Delete account';
    }
  });
  r3.append(del);

  panel.append(r1, r2, r3);
  row.append(who, actions, panel);
  return row;
}

$('userSearch').addEventListener('input', () => {
  clearTimeout(userSearchTimer);
  userSearchTimer = setTimeout(loadUsers, 250);
});

$('userForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('newEmail').value.trim();
  const password = $('newPass').value;
  if (!email || password.length < 10) return say($('userFormMsg'), 'Email and a password of at least 10 characters.', 'err');
  $('userCreate').disabled = true;
  try {
    const payload = { email, password };
    if ($('newPlatform').value) payload.platform_role = $('newPlatform').value;
    if ($('newOrg').value) { payload.org_id = $('newOrg').value; payload.org_role = $('newOrgRole').value; }
    const out = await api('/api/console/users', { method: 'POST', body: JSON.stringify(payload) });
    $('newEmail').value = '';
    $('newPass').value = '';
    const where = out.attached ? ` and added to the tenant as ${out.attached.role.replace('_', ' ')}` : '';
    say($('userFormMsg'), `Created ${email}${where}.`, 'ok');
    await loadUsers();
    if (out.attached) await loadTenants();
  } catch (err) {
    say($('userFormMsg'), err.message, 'err');
  }
  $('userCreate').disabled = false;
});

/* ------------------------------------------------------- view-as */

async function viewAs(id, email) {
  try {
    await api(`/api/console/impersonate/${id}`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'console view-as' }),
    });
    // Land in the practice app as them. The banner there is only on your own
    // screen; they are told nothing.
    window.location.href = '/app/';
  } catch (err) {
    say($('userMsg'), `Could not view as ${email}: ${err.message}`, 'err');
  }
}

/* ----------------------------------------------------------- log */

async function loadLog() {
  const list = $('logList');
  list.textContent = 'Loading.';
  try {
    const { impersonations } = await api('/api/console/impersonations');
    if (!impersonations.length) {
      list.textContent = 'No view-as sessions yet.';
      return;
    }
    list.replaceChildren(
      ...impersonations.map((im) => {
        const row = document.createElement('div');
        row.className = 'con-log-row';
        const who = document.createElement('span');
        who.className = 'con-log-who';
        who.textContent = `${im.actor_email} → ${im.target_email}`;
        const when = document.createElement('span');
        when.className = 'con-log-when';
        const started = new Date(im.started_at).toLocaleString();
        when.textContent = im.ended_at ? `${started} · ended` : `${started} · open`;
        row.append(who, when);
        return row;
      }),
    );
  } catch (err) {
    list.textContent = err.message;
  }
}

/* ----------------------------------------------------------- boot */

(async () => {
  try {
    me = (await api('/api/me')).user;
    $('whoEmail').textContent = me.email;
    if (!['owner', 'developer', 'business'].includes(me.platform_role)) {
      $('denied').hidden = false;
      return;
    }
    $('main').hidden = false;
    showPane('overview');
  } catch (err) {
    if (err.status === 401) { window.location.href = '/app/'; return; }
    $('denied').hidden = false;
  }
})();
