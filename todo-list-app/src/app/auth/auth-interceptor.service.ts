import {HttpEvent, HttpHandler, HttpInterceptor, HttpRequest} from "@angular/common/http";
import {Injectable} from "@angular/core";
import {Observable} from "rxjs";
import {LOCAL_STORAGE_AUTH_DATA_KEY} from "./auth.service";
import {LoggedUser} from "../models/logger-user.model";

@Injectable()
export class AuthInterceptorService implements HttpInterceptor {

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const rawAuthData = localStorage.getItem(LOCAL_STORAGE_AUTH_DATA_KEY);
    const loggedUser = LoggedUser.fromJson(rawAuthData);

    // Only add JWT token if user is logged in and token has not expired
    if (loggedUser && loggedUser.token) {
      const authRequest = req.clone({
        headers: req.headers.set('Authorization', `Bearer ${loggedUser.token}`)
      });
      return next.handle(authRequest);
    }

    return next.handle(req);
  }
}
