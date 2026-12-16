const TOKEN_KEY = 'ironRingToken'

async function call(path, options) {
  let res
  try {
    res = await fetch(path, options)
  } catch (e) {
    throw new Error('Serveur injoignable')
  }
  let data = {}
  try {
    data = await res.json()
  } catch (e) {
    data = {}
  }
  if (!res.ok) throw new Error(data.error || 'Erreur réseau')
  return data
}

function post(path, body) {
  return call(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch (e) {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch (e) {
    return
  }
}

export async function authenticate(mode, username, password) {
  const data = await post(mode === 'register' ? '/api/register' : '/api/login', { username, password })
  setToken(data.token)
  return data.username
}

export async function restoreSession() {
  const token = getToken()
  if (!token) return null
  try {
    const data = await call('/api/me', { headers: { Authorization: 'Bearer ' + token } })
    return data.username
  } catch (e) {
    setToken('')
    return null
  }
}

export async function logout() {
  const token = getToken()
  setToken('')
  try {
    await call('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })
  } catch (e) {
    return
  }
}
