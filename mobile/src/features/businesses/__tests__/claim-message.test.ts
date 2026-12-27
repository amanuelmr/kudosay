import { claimBody } from '../claim-message';

it('writes the form into the message and picks the method from the contact', () => {
  expect(claimBody({ role: 'owner', contact: ' 0911 000000 ', note: '' })).toEqual({
    method: 'phone',
    message: 'Role: owner\nContact: 0911 000000',
  });
  expect(claimBody({ role: 'manager', contact: 'a@b.com', note: ' Call after 5 ' })).toEqual({
    method: 'email',
    message: 'Role: manager\nContact: a@b.com\n\nCall after 5',
  });
});
