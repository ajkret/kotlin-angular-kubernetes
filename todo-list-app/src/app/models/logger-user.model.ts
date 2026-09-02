import { JwtPayload } from "jwt-decode"

export class LoggedUser {
  constructor(
    public id: string,
    private _token: string,
    private _tokenExpirationDate: number,
    public decodedToken: JwtPayload,
    public dbId?: number
  ) { }

  get token(): string | undefined {
    if (!this._tokenExpirationDate || Date.now() > this._tokenExpirationDate) {
      return undefined;
    }
    return this._token;
  }

  static fromJson(json: string | null): LoggedUser | null {
    if (!json) {
      return null;
    }
    try {
      const data = JSON.parse(json);
      if (!data || typeof data !== 'object') {
        return null;
      }
      return Object.assign(new LoggedUser('', '', 0, undefined as unknown as JwtPayload), data);
    } catch {
      return null;
    }
  }
}

