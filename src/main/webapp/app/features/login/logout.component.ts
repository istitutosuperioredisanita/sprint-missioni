import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';

import { AuthService } from '../../core/auth/auth.service';

/**
 * Rotta /logout: chiama AuthService.logout(), che
 * cancella sessione e token e riporta alla pagina iniziale (o al logout del SSO senza token).
 */
@Component({
  selector: 'app-logout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class LogoutComponent implements OnInit {
  private readonly auth = inject(AuthService);

  ngOnInit(): void {
    this.auth.logout();
  }
}
