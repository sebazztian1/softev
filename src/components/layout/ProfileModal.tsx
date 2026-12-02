import React, { useEffect, useState } from 'react';
import { usePortal } from '../../context/PortalContext';
import { Modal } from '../ui/Modal';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, onClose }) => {
  const { currentUser, updateProfile } = usePortal();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (currentUser && open) {
      setName(currentUser.name);
      setEmail(currentUser.email);
    }
  }, [currentUser, open]);

  if (!currentUser) return null;

  const isMahasiswa = currentUser.role === 'mahasiswa';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || (!isMahasiswa && !name.trim())) return;
    updateProfile({ name, email });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Ubah Profil Pengguna" maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-username" className="mb-2 block body-medium">Username</label>
            <input
              id="profile-username"
              type="text"
              value={currentUser.username}
              disabled
              className="input-field font-mono"
            />
          </div>
          <div>
            <label htmlFor="profile-identifier" className="mb-2 block body-medium">
              {isMahasiswa ? 'NRP / NIM' : 'NIDN'}
            </label>
            <input
              id="profile-identifier"
              type="text"
              value={currentUser.identifier}
              disabled
              className="input-field font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-department" className="mb-2 block body-medium">Jurusan / Program Studi</label>
            <input
              id="profile-department"
              type="text"
              value={currentUser.department}
              disabled
              className="input-field"
            />
          </div>
          {isMahasiswa && (
            <div>
              <label htmlFor="profile-gpa" className="mb-2 block body-medium">IPK</label>
              <input
                id="profile-gpa"
                type="text"
                value={currentUser.ipk?.toFixed(2) ?? '-'}
                disabled
                className="input-field font-mono"
              />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="profile-name" className="mb-2 block body-medium">
            Nama Lengkap
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isMahasiswa}
            required
            className="input-field"
          />
          {isMahasiswa && (
            <p className="mt-2 text-xs text-ink-secondary">
              Data username, nama, jurusan, dan IPK dikelola otomatis oleh sistem akademik.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="profile-email" className="mb-2 block body-medium">
            Alamat Email
          </label>
          <input
            id="profile-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input-field"
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Batal
          </button>
          <button type="submit" className="btn-primary">
            Submit
          </button>
        </div>
      </form>
    </Modal>
  );
};
