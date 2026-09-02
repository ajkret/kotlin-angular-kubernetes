import {Component, OnDestroy, OnInit} from '@angular/core';
import {AuthService} from "../auth/auth.service";
import {filter, map, Subscription} from "rxjs";
import {ActivatedRoute, NavigationEnd, Router} from "@angular/router";

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent implements OnInit, OnDestroy {
  showHeader = true;
  username: string | null = null;
  private navigationSubscription?: Subscription;
  private authSubscription?: Subscription;

  constructor(private authService: AuthService, private router: Router, private route: ActivatedRoute) {
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
    this.authSubscription?.unsubscribe();
  }

  ngOnInit() {
    // Determine header visibility on initial load
    this.updateHeaderVisibility();

    // Listen to route changes
    this.navigationSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.route),
      map(route => {
        while (route.firstChild) route = route.firstChild;
        return route;
      }),
      filter(route => route.outlet === 'primary')
    ).subscribe(route => {
      this.showHeader = route.snapshot.url.toString() !== 'auth';
    });

    // Track authenticated user for navbar display
    this.authSubscription = this.authService.authenticatedUser.subscribe(user => {
      if (user) {
        const decoded = user.decodedToken as Record<string, any> | undefined;
        this.username = decoded?.['name'] || user.id;
      } else {
        this.username = null;
      }
    });
  }

  private updateHeaderVisibility() {
    this.showHeader = !this.router.url.includes('auth');
  }

  logout(event?: Event) {
    if (event) {
      event.preventDefault();
    }
    this.authService.signout();
  }

  isAuthenticated(): boolean {
    return this.authService.isAuthenticated();
  }
}
