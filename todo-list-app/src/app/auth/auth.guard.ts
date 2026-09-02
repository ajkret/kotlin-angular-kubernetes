import {ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, UrlTree} from '@angular/router'
import {inject} from '@angular/core'
import {AuthService, LOCAL_STORAGE_AUTH_DATA_KEY} from "./auth.service";
import {map, Observable} from 'rxjs'
import {LoggedUser} from "../models/logger-user.model";

export function CreateAuthGuard(): CanActivateFn {
  return (_route: ActivatedRouteSnapshot, _state: RouterStateSnapshot): boolean | UrlTree => {
    const router = inject(Router);
    const authService = inject(AuthService);

    if (authService.isAuthenticated()) {
      return true;
    }

    const authData = localStorage.getItem(LOCAL_STORAGE_AUTH_DATA_KEY);
    if (authData) {
      const loggedUser = LoggedUser.fromJson(authData);
      if (loggedUser && loggedUser.token) {
        return true;
      }
    }

    return router.createUrlTree(['/auth']);
  };
}
