import {HttpClient, HttpErrorResponse, HttpHeaders, HttpParams} from "@angular/common/http"
import {Injectable} from "@angular/core"
import {BehaviorSubject, Observable, catchError, tap, throwError} from "rxjs"
import * as jwt_decode from "jwt-decode"
import {LoggedUser} from "../models/logger-user.model";
import {environment} from "../../environments/environment";
import {Router} from "@angular/router";
import {User} from "../models/user.model";

export const LOCAL_STORAGE_AUTH_DATA_KEY = 'todo-list-app-user';

interface AuthenticationResponse {
  access_token: string,
  expires_in: number,
  refresh_expires_in: number,
  refresh_token: string,
  token_type: string,
  'not-before-policy': number,
  session_state: string,
  scope: string
}

@Injectable({providedIn: 'root'})
export class AuthService {
  authenticatedUser = new BehaviorSubject<LoggedUser | null>(null);
  loggedUser: LoggedUser | null = null;
  userId: number | undefined;

  constructor(private http: HttpClient, private router: Router) {
  }

  // Error Handling from http pipe()
  private handleAuthenticationErrors(errorResponse: HttpErrorResponse) {
    if (errorResponse.status === 401) {
      return throwError(() => new Error('Invalid credentials or unauthorized access'));
    }
    if (errorResponse.status === 400 && errorResponse.error?.error_description) {
      return throwError(() => new Error(errorResponse.error.error_description));
    }
    return throwError(() => new Error(errorResponse.error?.message || 'Authentication error. Please try again.'));
  }

  // Handle successful authentication - http.pipe()
  private handleAuthentication(data: AuthenticationResponse): void {
    const tokenInfo = jwt_decode.jwtDecode(data.access_token);
    const username = (tokenInfo as Record<string, any>)['preferred_username'] || 'user';
    const expiration = tokenInfo.exp ? tokenInfo.exp * 1000 : Date.now() + (data.expires_in * 1000);

    this.loggedUser = new LoggedUser(username, data.access_token, expiration, tokenInfo);

    // Store data for auto-login
    localStorage.setItem(LOCAL_STORAGE_AUTH_DATA_KEY, JSON.stringify(this.loggedUser));
    this.authenticatedUser.next(this.loggedUser);

    // Sync user with backend and persist dbId
    this.updateUser(this.loggedUser);

    this.router.navigate(['/todo']);
  }

  // Called from AppComponent OnInit() to load user from localStorage
  autoSignin() {
    const authData = localStorage.getItem(LOCAL_STORAGE_AUTH_DATA_KEY);
    if (authData) {
      const user = LoggedUser.fromJson(authData);
      if (user && user.token) {
        this.loggedUser = user;
        if (user.dbId) {
          this.userId = user.dbId;
        }
        this.authenticatedUser.next(user);
        // Refresh user details and database ID with backend
        this.updateUser(user);
        return;
      }
    }
    this.router.navigate(['/auth']);
  }

  // Sign In process - called from Form submit
  signIn(username: string, password: string): Observable<AuthenticationResponse> {
    const body = new HttpParams()
      .set('username', username)
      .set('password', password)
      .set('client_id', 'todo')
      .set('grant_type', 'password');

    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/x-www-form-urlencoded'
      })
    };

    return this.http.post<AuthenticationResponse>(environment.authenticationUrl, body.toString(), httpOptions)
      .pipe(
        catchError(errorResponse => this.handleAuthenticationErrors(errorResponse)),
        tap(data => this.handleAuthentication(data))
      );
  }

  signout() {
    this.loggedUser = null;
    this.userId = undefined;
    localStorage.removeItem(LOCAL_STORAGE_AUTH_DATA_KEY);
    this.authenticatedUser.next(null);
    this.router.navigate(['/auth']);
  }

  updateUser(loggedUser: LoggedUser): Observable<number> {
    const decoded = loggedUser.decodedToken as Record<string, any> | undefined;
    const name = decoded?.['name'] || loggedUser.id;
    const email = decoded?.['email'] || '';
    const body = new User(loggedUser.id, name, email);
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };

    const request$ = this.http.post<number>(`${environment.apiUrl}/user`, body, httpOptions).pipe(
      tap(dbId => {
        this.userId = dbId;
        if (this.loggedUser) {
          this.loggedUser.dbId = dbId;
          localStorage.setItem(LOCAL_STORAGE_AUTH_DATA_KEY, JSON.stringify(this.loggedUser));
        }
      }),
      catchError(err => {
        return throwError(() => new Error('Could not update User in backend'));
      })
    );

    request$.subscribe({ error: () => {} });
    return request$;
  }

  isAuthenticated(): boolean {
    return !!(this.loggedUser && this.loggedUser.token);
  }
}
