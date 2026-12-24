import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const signUp = vi.fn();
const resetPasswordForEmail = vi.fn();
const setSession = vi.fn();
const updateUser = vi.fn();
const startCheckout = vi.fn();
let session: { access_token: string } | null = null;
let recoveryLink: unknown = null;
vi.mock('@/lib/account', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/account')>()),
  accountsEnabled: true,
  getClient: () => ({ auth: { signUp, resetPasswordForEmail, setSession, updateUser } }),
  getRecovery: () => recoveryLink,
  clearRecovery: vi.fn(),
  startCheckout: (...a: unknown[]) => startCheckout(...a),
  useAccount: () => ({ loading: false, session, subscription: null, entitled: false, refresh: vi.fn(), signOut: vi.fn() }),
}));
import AccountFlow from './AccountFlow';

beforeEach(() => { localStorage.clear(); resetPasswordForEmail.mockReset(); setSession.mockReset(); updateUser.mockReset(); recoveryLink = null; signUp.mockReset(); startCheckout.mockReset(); session = null; });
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

it('shows the exact plan and total before paying, and charges that plan only', async () => {
  session = { access_token: 'tok' };
  localStorage.setItem('mox.pending-plan.v1', JSON.stringify({ planId: 'premium', billing: 'annual', at: Date.now() }));
  startCheckout.mockResolvedValue({ error: 'provider_error' });
  render(<MemoryRouter><AccountFlow initial="signup" onBack={vi.fn()} /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Confira seu plano' })).toBeInTheDocument();
  expect(screen.getByLabelText('Total a pagar')).toHaveTextContent('R$ 224,16');
  expect(screen.getByText('Premium')).toBeInTheDocument();
  expect(startCheckout).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Ir para o pagamento' }));
  await vi.waitFor(() => expect(startCheckout).toHaveBeenCalledWith('premium', 'annual', 'tok'));
});

it('ignores a plan left over from an old visit', async () => {
  session = { access_token: 'tok' };
  const onBack = vi.fn();
  localStorage.setItem('mox.pending-plan.v1', JSON.stringify({ planId: 'premium', billing: 'monthly', at: Date.now() - 3 * 60 * 60 * 1000 }));
  render(<MemoryRouter><AccountFlow initial="signup" onBack={onBack} /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Qual é o seu e-mail?' })).toBeInTheDocument();
  expect(startCheckout).not.toHaveBeenCalled();
});

it('does not pay a stored plan when the user came in through "Entrar"', async () => {
  session = { access_token: 'tok' };
  localStorage.setItem('mox.pending-plan.v1', JSON.stringify({ planId: 'premium', billing: 'monthly', at: Date.now() }));
  render(<MemoryRouter><AccountFlow initial="signin" onBack={vi.fn()} /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Entre' })).toBeInTheDocument();
  expect(startCheckout).not.toHaveBeenCalled();
});

it('sends a password recovery link from the sign-in screen without revealing if the account exists', async () => {
  resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  render(<MemoryRouter><AccountFlow initial="signin" onBack={vi.fn()} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }));
  fireEvent.change(await screen.findByLabelText('Endereço de e-mail'), { target: { value: 'ana@exemplo.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }));
  expect(await screen.findByRole('heading', { name: 'Confira seu e-mail' })).toBeInTheDocument();
  expect(resetPasswordForEmail).toHaveBeenCalledWith('ana@exemplo.com', { redirectTo: window.location.origin });
});

it('validates the new password and saves it from a recovery link', async () => {
  recoveryLink = { accessToken: 'a', refreshToken: 'r' };
  setSession.mockResolvedValue({ error: null });
  updateUser.mockResolvedValue({ error: null });
  render(<MemoryRouter><AccountFlow initial="reset" onBack={vi.fn()} /></MemoryRouter>);
  fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'curta' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('10 caracteres');
  fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'uma-senha-boa-9' } });
  fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: 'outra-senha-9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('não são iguais');
  expect(updateUser).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: 'uma-senha-boa-9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
  expect(await screen.findByRole('heading', { name: 'Senha atualizada' })).toBeInTheDocument();
  expect(updateUser).toHaveBeenCalledWith({ password: 'uma-senha-boa-9' });
});

it('offers a new link when the recovery link is expired', async () => {
  recoveryLink = { expired: true };
  render(<MemoryRouter><AccountFlow initial="reset" onBack={vi.fn()} /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Este link não vale mais' })).toBeInTheDocument();
});
