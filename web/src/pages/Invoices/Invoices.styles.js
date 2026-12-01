import styled from 'styled-components';
import { Card } from '../../component/ui/UIComponents';
import { COLORS, RADIUS } from '../../styles/palette';

export const PageHeader = styled.header`
  margin-bottom: 1.75rem;

  h1 {
    margin-bottom: 0.45rem;
    color: #00e5ff;
    font-size: 1.8rem;
  }

  p {
    color: rgba(255, 255, 255, 0.72);
  }
`;

export const Tabs = styled.div`
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
`;

export const TabButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.8rem 1rem;
  border: 0;
  border-bottom: 2px solid ${({ $active }) => ($active ? '#00e5ff' : 'transparent')};
  background: transparent;
  color: ${({ $active }) => ($active ? '#00e5ff' : 'rgba(255, 255, 255, 0.65)')};
  cursor: pointer;
  font: inherit;
  font-weight: 600;

  &:focus-visible {
    outline: 2px solid #00e5ff;
    outline-offset: 2px;
  }
`;

export const Panel = styled(Card)`
  min-width: 0;
  margin-bottom: 1.25rem;
  padding: 1.5rem;
  border-color: rgba(255, 255, 255, 0.1);
  background: ${COLORS.PRIMARY_CONTAINER};
  color: ${COLORS.SURFACE_CARD};
`;

export const SectionHeading = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  margin-bottom: 1.25rem;

  h2 {
    font-size: 1.1rem;
  }

  > span {
    color: rgba(255, 255, 255, 0.62);
    font-size: 0.82rem;
  }
`;

export const InvoiceRowHeading = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.6rem;

  > div {
    min-width: 0;
  }

  strong {
    display: block;
    color: #a5f3fc;
    font-weight: 600;
  }
`;

export const InvoiceViewButton = styled.button`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0.35rem;
  border: 1px solid rgba(0, 229, 255, 0.42);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 229, 255, 0.08);
  color: #a5f3fc;
  cursor: pointer;
  font-size: 1.2rem;

  &:hover {
    background: rgba(0, 229, 255, 0.16);
    color: #fff;
  }

  &:focus-visible {
    outline: 2px solid #00e5ff;
    outline-offset: 3px;
  }
`;

export const InvoiceDialog = styled.dialog`
  width: min(780px, calc(100vw - 2rem));
  max-height: 90vh;
  margin: auto;
  padding: 0;
  overflow-y: auto;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: ${RADIUS.LG};
  background: ${COLORS.PRIMARY_CONTAINER};
  color: ${COLORS.SURFACE_CARD};

  &::backdrop {
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(4px);
  }
`;

export const InvoiceDialogContent = styled.div`
  padding: 1.5rem;
`;

export const MovementDialog = styled(InvoiceDialog)`
  width: min(560px, calc(100vw - 2rem));
`;

export const DialogActions = styled.div`
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

export const InvoiceDetailGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  margin-bottom: 1.25rem;

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;

export const InvoiceDetailItem = styled.div`
  min-width: 0;
  padding: 0.9rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.12);

  span {
    display: block;
    margin-bottom: 0.3rem;
    color: rgba(255, 255, 255, 0.58);
    font-size: 0.78rem;
  }

  strong {
    overflow-wrap: anywhere;
    color: #fff;
    font-size: 0.92rem;
  }
`;

export const FilterBar = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
  gap: 0.75rem;
  margin-bottom: 1.25rem;

  @media (max-width: 760px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`;

export const FilterField = styled.label`
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.35rem;
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.82rem;
  font-weight: 600;
`;

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
`;

export const FormGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

export const FormField = styled.div`
  display: flex;
  grid-column: ${({ $fullWidth }) => ($fullWidth ? '1 / -1' : 'auto')};
  min-width: 0;
  flex-direction: column;
  gap: 0.4rem;

  label {
    font-size: 0.88rem;
    font-weight: 600;
  }
`;

export const FormInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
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

    option:hover,
    option:checked {
      background: #164e63;
      color: #fff;
    }
  }
`;

export const InvoiceList = styled.div`
  width: 100%;
  overflow-x: auto;
  border-radius: ${RADIUS.MD};

  table {
    min-width: 780px;
    background: transparent;
    color: ${COLORS.SURFACE_CARD};
  }

  th {
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.62);
  }

  td {
    border-color: rgba(255, 255, 255, 0.08);
    background: transparent;
    color: rgba(255, 255, 255, 0.82);
    vertical-align: top;
  }

  tr:hover td {
    background-color: #123143;
    color: #fff;
  }

  tr.invoice-row--pending td:first-child {
    border-left: 3px solid #f87171;
  }

  .invoice-status--pending {
    background: rgba(248, 113, 113, 0.16);
    color: #fca5a5;
  }

  .invoice-status--settled {
    background: rgba(52, 211, 153, 0.16);
    color: #6ee7b7;
  }

  .invoice-date-countdown {
    color: #a5f3fc;
    font-weight: 600;
  }

  .invoice-date-countdown--overdue {
    color: #fca5a5;
  }

  td span:not([class]) {
    display: block;
    margin-top: 0.25rem;
    color: rgba(255, 255, 255, 0.58);
    font-size: 0.78rem;
  }

  td.numeric {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
`;

export const ActionCell = styled.div`
  display: flex;
  min-width: 170px;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
`;

export const ActionForm = styled.form`
  display: flex;
  width: min(100%, 260px);
  flex-direction: column;
  gap: 0.5rem;
`;

export const MovementList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.75rem;
`;

export const MovementCard = styled.section`
  padding: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.12);

  h3 {
    margin-bottom: 0.75rem;
    color: #00e5ff;
    font-size: 0.95rem;
  }
`;

export const AccountMovementList = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 0.75rem;
  margin-top: 1rem;
`;

export const AccountMovementCard = styled.section`
  min-width: 0;
  padding: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.12);

  h3 {
    margin-bottom: 0.65rem;
    color: #a5f3fc;
    font-size: 0.95rem;
  }

  p {
    margin: 0.3rem 0;
    color: rgba(255, 255, 255, 0.7);
    font-size: 0.84rem;
  }
`;

export const AllocationRows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
`;

export const AllocationRow = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  padding: 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: ${RADIUS.MD};

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

export const EmptyState = styled.p`
  padding: 0.5rem 0;
  color: rgba(255, 255, 255, 0.68);
  font-size: 0.9rem;

  a {
    color: #00e5ff;
  }
`;

export const StatusMessage = styled.p`
  margin-bottom: 1rem;
  color: ${({ $error }) => ($error ? '#fda4af' : '#5eead4')};
`;
