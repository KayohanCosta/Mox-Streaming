import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const signUp = vi.fn();
vi.mock('@/lib/account', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/account')>()),
  accountsEnabled: true,
  getClient: () => ({ auth: { signUp } }),
  useAccount: () => ({ loading: false, session: null, subscription: null, entitled: false, refresh: vi.fn(), signOut: vi.fn() }),
}));
import AccountFlow from './AccountFlow';

beforeEach(() => { localStorage.clear(); signUp.mockReset(); });
afterEach(cleanup);

const go = async () => {
  render(<MemoryRouter><AccountFlow initial="signup" onBack={vi.fn()} /></MemoryRouter>);
  fireEvent.change(await screen.findByLabelText('Endereço de e-mail'), { target: { value: 'ana@exemplo.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('heading', { name: 'Crie sua conta' });
};
const fill = (password: string, confirm = 'ana@exemplo.com') => {
  fireEvent.change(screen.getByLabelText('Confirmar endereço de e-mail'), { target: { value: confirm } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText('Sobrenome'), { target: { value: 'Lima' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
};

it('validates the sign-up form before calling the backend', async () => {
  await go();
  fill('curta');
  expect(await screen.findByRole('alert')).toHaveTextContent('10 caracteres');
  fill('uma-senha-boa-9', 'outro@exemplo.com');
  expect(await screen.findByRole('alert')).toHaveTextContent('e-mails não são iguais');
  expect(signUp).not.toHaveBeenCalled();
});

it('asks to confirm the e-mail when the project has no session after sign-up', async () => {
  signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
  await go();
  fill('uma-senha-boa-9');
  expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument();
  expect(signUp.mock.calls[0][0]).toMatchObject({ email: 'ana@exemplo.com', options: { data: { first_name: 'Ana', last_name: 'Lima' } } });
});

it('tells existing users to sign in', async () => {
  signUp.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null });
  await go();
  fill('uma-senha-boa-9');
  expect(await screen.findByRole('alert')).toHaveTextContent('já tem uma conta');
});

it('explains why sign-up was refused', async () => {
  signUp.mockResolvedValueOnce({ data: { user: null, session: null }, error: { message: 'x', code: 'over_email_send_rate_limit' } });
  await go();
  fill('uma-senha-boa-9');
  expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas');
  signUp.mockResolvedValueOnce({ data: { user: null, session: null }, error: { message: 'x', code: 'email_address_invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect(await screen.findByText(/não é aceito/)).toBeInTheDocument();
});
