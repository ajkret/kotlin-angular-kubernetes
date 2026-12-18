const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';

export const environment = {
  production: true,
  apiUrl: '/api',
  authenticationUrl: isHttps
    ? 'https://auth.localtest.me:8443/realms/myrealm/protocol/openid-connect/token'
    : 'http://auth.localtest.me:8080/realms/myrealm/protocol/openid-connect/token'
};
