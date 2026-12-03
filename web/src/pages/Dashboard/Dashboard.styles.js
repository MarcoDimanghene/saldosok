import styled from 'styled-components';
import { COLORS, RADIUS } from '../../styles/palette';
import { Card } from '../../component/ui/UIComponents';

export const DashboardContainer = styled.div`
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
`;

export const DashboardHeader = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 2rem;

  @media (max-width: 700px) {
    flex-direction: column;
  }
`;

export const DashboardTitle = styled.h1`
  margin-bottom: 0.4rem;
  color: #00e5ff;
  font-size: 2rem;

  @media (max-width: 540px) {
    font-size: 1.6rem;
    overflow-wrap: anywhere;
  }
`;

export const DashboardSubtitle = styled.p`
  color: rgba(255, 255, 255, 0.72);
`;

export const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

export const DashboardCard = styled(Card)`
  min-width: 0;
  margin-bottom: 1.25rem;
  padding: 1.5rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: ${RADIUS.LG};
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

  > span {
    color: rgba(255, 255, 255, 0.58);
    font-size: 0.8rem;
  }
`;

export const SectionTitle = styled.h2`
  font-size: 1.05rem;
`;

export const WeekList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
`;

export const WeekSection = styled.section`
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 0, 0, 0.1);

  ${({ $overdue }) => $overdue && `
    border-color: rgba(255, 180, 76, 0.2);
    background: rgba(255, 180, 76, 0.025);

    .week-heading {
      background: rgba(255, 180, 76, 0.055);
    }

    .week-heading strong {
      color: #ffc078;
    }

    .overdue-row td {
      background: rgba(255, 180, 76, 0.025);
    }
  `}

  .week-heading {
    display: grid;
    grid-template-columns: minmax(8rem, 0.7fr) minmax(0, 2fr) minmax(8rem, 0.7fr);
    align-items: center;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    background: rgba(255, 255, 255, 0.035);

    strong {
      color: #00e5ff;
      font-size: 0.92rem;
    }

    span {
      color: rgba(255, 255, 255, 0.65);
      font-size: 0.82rem;
    }

    b {
      justify-self: end;
      color: #fff;
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 600px) {
      grid-template-columns: 1fr auto;

      span {
        grid-column: 1;
      }

      b {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }
  }

  .week-empty {
    padding: 0.85rem 1rem;
    color: rgba(255, 255, 255, 0.55);
    font-size: 0.84rem;
  }
`;

export const TableWrap = styled.div`
  width: 100%;
  overflow-x: auto;

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }

  th,
  td {
    padding: 0.75rem 1rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    white-space: nowrap;
  }

  th {
    color: rgba(255, 255, 255, 0.56);
    font-size: 0.75rem;
    font-weight: 600;
  }

  td {
    color: rgba(255, 255, 255, 0.82);
    font-size: 0.86rem;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  tbody td:last-child {
    color: #fff;
    font-variant-numeric: tabular-nums;
  }

  input[type='checkbox'] {
    width: 1rem;
    height: 1rem;
    accent-color: #00e5ff;
    cursor: pointer;
  }

  .amount-hint {
    display: block;
    margin-top: 0.25rem;
    color: rgba(255, 255, 255, 0.5);
    font-size: 0.72rem;
  }
`;

export const AmountInput = styled.input`
  width: 8.5rem;
  padding: 0.45rem 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: ${RADIUS.SM};
  outline: none;
  background: rgba(0, 0, 0, 0.22);
  color: #fff;
  font: inherit;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;

  &:focus {
    border-color: rgba(0, 229, 255, 0.65);
  }

  &[aria-invalid='true'] {
    border-color: rgba(248, 113, 113, 0.65);
  }
`;

export const OverdueBadge = styled.span`
  display: inline-block;
  margin-left: 0.5rem;
  padding: 0.15rem 0.4rem;
  border-radius: ${RADIUS.FULL};
  background: rgba(255, 180, 76, 0.1);
  color: #ffc078;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.01em;
`;

export const SelectionBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.8rem;
  margin-bottom: 1rem;
  padding: 0.85rem 1rem;
  border: 1px solid rgba(0, 229, 255, 0.18);
  border-radius: ${RADIUS.MD};
  background: rgba(0, 229, 255, 0.055);

  > div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 1rem;
  }

  strong {
    color: #fff;
  }

  span {
    color: rgba(255, 255, 255, 0.68);
    font-variant-numeric: tabular-nums;
  }
`;

export const Pagination = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1rem;

  > span {
    color: rgba(255, 255, 255, 0.65);
    font-size: 0.85rem;
  }

  > div {
    display: flex;
    gap: 0.5rem;
  }
`;

export const EmptyState = styled.p`
  padding: 1rem 0;
  color: rgba(255, 255, 255, 0.65);
  font-size: 0.9rem;
`;

export const LoadingState = styled.p`
  padding: 1.5rem;
  border: 1px solid rgba(0, 229, 255, 0.15);
  border-radius: ${RADIUS.MD};
  background: ${COLORS.PRIMARY_CONTAINER};
  color: rgba(255, 255, 255, 0.78);
`;

export const ErrorMessage = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  padding: 1rem 1.25rem;
  border: 1px solid rgba(248, 113, 113, 0.3);
  border-radius: ${RADIUS.MD};
  background: rgba(127, 29, 29, 0.22);
  color: #fecaca;
`;

export const Message = styled.div`
  margin-bottom: 1rem;
  padding: 0.8rem 1rem;
  border: 1px solid ${({ $error }) => (
    $error ? 'rgba(248, 113, 113, 0.3)' : 'rgba(74, 222, 128, 0.25)'
  )};
  border-radius: ${RADIUS.MD};
  background: ${({ $error }) => (
    $error ? 'rgba(127, 29, 29, 0.22)' : 'rgba(20, 83, 45, 0.2)'
  )};
  color: ${({ $error }) => ($error ? '#fecaca' : '#bbf7d0')};
  font-size: 0.9rem;
`;
