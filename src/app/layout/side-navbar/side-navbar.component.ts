import {
  Component,
  OnDestroy,
  OnInit
} from '@angular/core';

import {
  NavigationEnd,
  Router
} from '@angular/router';

import { MessageService } from 'primeng/api';
import { filter, Subscription } from 'rxjs';

import {
  SIDEBAR_MENU,
  SidebarMenuItem
} from 'src/app/core/constants/side-navbar-menu.constants';

@Component({
  selector: 'app-side-navbar',
  templateUrl: './side-navbar.component.html',
  styleUrls: ['./side-navbar.component.scss']
})
export class SideNavbarComponent implements OnInit, OnDestroy {

  username = '';

  menuItems: SidebarMenuItem[] = SIDEBAR_MENU;

  private routerSubscription?: Subscription;

  private readonly activeRouteOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored'
  } as const;

  constructor(
    private router: Router,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.username = localStorage.getItem('user_name') || 'User';

    // Expand the parent menus for the current route.
    this.expandActiveParents(this.menuItems);

    // Keep the correct parents expanded after navigation.
    this.routerSubscription = this.router.events
      .pipe(
        filter(
          (event): event is NavigationEnd =>
            event instanceof NavigationEnd
        )
      )
      .subscribe(() => {
        this.expandActiveParents(this.menuItems);
      });
  }

  ngOnDestroy(): void {
    this.routerSubscription?.unsubscribe();
  }

  /**
   * Toggle any menu group, including nested groups.
   */
  toggleMenu(item: SidebarMenuItem): void {
    if (!item.children?.length) {
      return;
    }

    item.expanded = !item.expanded;
  }

  /**
   * Check whether a menu or any of its descendants
   * matches the current route.
   */
  hasActiveDescendant(item: SidebarMenuItem): boolean {
    if (!item.children?.length) {
      return this.isRouteActive(item.route);
    }

    return item.children.some(child =>
      this.isRouteActive(child.route) ||
      this.hasActiveDescendant(child)
    );
  }

  /**
   * Check whether a leaf item's route is active.
   */
  private isRouteActive(route?: string): boolean {
    if (!route) {
      return false;
    }

    return this.router.isActive(
      route,
      this.activeRouteOptions
    );
  }

  /**
   * Automatically expand every ancestor of the
   * currently active leaf item.
   */
  private expandActiveParents(
    items: SidebarMenuItem[]
  ): boolean {
    let containsActiveRoute = false;

    for (const item of items) {
      if (!item.children?.length) {
        if (this.isRouteActive(item.route)) {
          containsActiveRoute = true;
        }

        continue;
      }

      const childIsActive = this.expandActiveParents(
        item.children
      );

      if (childIsActive) {
        item.expanded = true;
        containsActiveRoute = true;
      }
    }

    return containsActiveRoute;
  }

  /**
   * Clear the local session and navigate to login.
   */
  logout(): void {
    const sessionKeys = [
      'access_token',
      'refresh_token',
      'token_type',
      'expires_at',
      'expires_in',
      'user_name',
      'user_role'
    ];

    sessionKeys.forEach(key => localStorage.removeItem(key));

    this.navigateToLogin();
  }

  private navigateToLogin(): void {
    this.messageService.add({
      severity: 'success',
      summary: 'Logged Out',
      detail: 'You have been logged out successfully.',
      life: 2000
    });

    setTimeout(() => {
      this.router.navigate(['/login']);
    }, 300);
  }
}
