import styled from 'styled-components';
import { COLORS, RADIUS } from '../../styles/palette';

export const PageContainer = styled.main`
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
`;

export const PageHeader = styled.header`
  h1 {
    margin-bottom: 0.45rem;
    color: #00e5ff;
    font-size: 1.8rem;
  }

  p {
    color: rgba(255, 255, 255, 0.72);
  }
`;

export const Panel = styled.section`
  min-width: 0;
  padding: 1.5rem;
  border: 1px solid rgba(0, 229, 255, 0.15);
  border-radius: ${RADIUS.LG};
  background: ${COLORS.PRIMARY_CONTAINER};
  color: ${COLORS.SURFACE_CARD};
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);

  h2 {
    margin-bottom: 1rem;
    font-size: 1.1rem;
  }
`;

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const FormGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

export const FormField = styled.label`
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.88rem;
  font-weight: 600;

  > span {
    color: rgba(255, 255, 255, 0.62);
    font-size: 0.78rem;
    font-weight: 400;
  }
`;

export const FormInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 0.65rem 0.75rem;
  border: 1px solid ${COLORS.OUTLINE};
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.2);
  color: ${COLORS.SURFACE_CARD};
  font: inherit;

  &:focus {
    outline: 2px solid #00e5ff;
    outline-offset: 1px;
  }

  option {
    background: ${COLORS.PRIMARY_CONTAINER};
    color: ${COLORS.SURFACE_CARD};
  }

  &:where(select) {
    color-scheme: dark;
  }
`;

export const NotesInput = styled.textarea`
  box-sizing: border-box;
  width: 100%;
  min-height: 88px;
  padding: 0.65rem 0.75rem;
  border: 1px solid ${COLORS.OUTLINE};
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.2);
  color: ${COLORS.SURFACE_CARD};
  font: inherit;
  resize: vertical;

  &:focus {
    outline: 2px solid #00e5ff;
    outline-offset: 1px;
  }
`;

export const PrimaryButton = styled.button`
  align-self: flex-start;
  min-height: 44px;
  padding: 0.65rem 1rem;
  border: 0;
  border-radius: ${RADIUS.MD};
  background: #00e5ff;
  color: ${COLORS.PRIMARY};
  cursor: pointer;
  font: inherit;
  font-weight: 700;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
`;

export const SecondaryButton = styled.button`
  min-height: 38px;
  padding: 0.45rem 0.75rem;
  border: 1px solid ${COLORS.OUTLINE};
  border-radius: ${RADIUS.MD};
  background: transparent;
  color: ${COLORS.SURFACE_CARD};
  cursor: pointer;
  font: inherit;

  &:hover {
    border-color: #00e5ff;
    color: #00e5ff;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
`;

export const Message = styled.p`
  margin: 0;
  color: ${({ $error }) => ($error ? '#fda4af' : '#5eead4')};
`;

export const FilterRow = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1rem;
`;

export const TableWrap = styled.div`
  overflow-x: auto;
  border-radius: ${RADIUS.MD};

  table {
    width: 100%;
    min-width: 850px;
    border-collapse: collapse;
    color: ${COLORS.SURFACE_CARD};
    text-align: left;
  }

  th,
  td {
    padding: 0.85rem 0.9rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.09);
    vertical-align: top;
  }

  th {
    color: rgba(255, 255, 255, 0.62);
    font-size: 0.76rem;
    text-transform: uppercase;
  }

  td {
    font-size: 0.88rem;
  }

  tr:last-child td {
    border-bottom: 0;
  }
`;

export const DetailText = styled.span`
  display: block;
  margin-top: 0.2rem;
  color: rgba(255, 255, 255, 0.58);
  font-size: 0.78rem;
  overflow-wrap: anywhere;
`;

export const StatusBadge = styled.span`
  display: inline-flex;
  padding: 0.25rem 0.55rem;
  border-radius: ${RADIUS.FULL};
  background: ${({ $status }) => (
    $status === 'REALIZADO'
      ? 'rgba(52, 211, 153, 0.16)'
      : $status === 'CANCELADO'
        ? 'rgba(248, 113, 113, 0.16)'
        : 'rgba(250, 204, 21, 0.14)'
  )};
  color: ${({ $status }) => (
    $status === 'REALIZADO'
      ? '#6ee7b7'
      : $status === 'CANCELADO'
        ? '#fca5a5'
        : '#fde68a'
  )};
  font-size: 0.74rem;
  font-weight: 700;
`;

export const ExecutionForm = styled(Form)`
  min-width: 210px;
  margin-top: 0.65rem;

  ${FormGrid} {
    grid-template-columns: 1fr;
    gap: 0.65rem;
  }
`;

export const EmptyState = styled.p`
  padding: 1.25rem 0;
  color: rgba(255, 255, 255, 0.68);
`;
