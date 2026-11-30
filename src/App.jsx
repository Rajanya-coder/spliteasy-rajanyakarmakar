import React, { useEffect, useMemo, useState } from 'react';

const formatMoney = (cents) => new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD'
}).format(cents / 100);

async function request(path, options) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Could not reach the SplitEasy API.');
  if (!data) throw new Error('The SplitEasy API returned an invalid response.');
  return data;
}

export default function App() {
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [memberName, setMemberName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [participants, setParticipants] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const [people, costs, summary] = await Promise.all([
      request('/api/members'),
      request('/api/expenses'),
      request('/api/summary')
    ]);
    setMembers(people);
    setExpenses(costs);
    setBalances(summary.balances);
    setSettlements(summary.settlements);
    setPaidBy((current) => current || people[0]?.id || '');
    setParticipants(people.map((person) => person.id));
  }

  useEffect(() => {
    refresh()
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false));
  }, []);

  const totalSpent = useMemo(
    () => expenses.reduce((total, expense) => total + expense.amountCents, 0),
    [expenses]
  );

  async function addMember(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await request('/api/members', {
        method: 'POST',
        body: JSON.stringify({ name: memberName })
      });
      setMemberName('');
      await refresh();
      setNotice('Friend added to your circle.');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function addExpense(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await request('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({ description, amount, paidBy, participants })
      });
      setDescription('');
      setAmount('');
      await refresh();
      setNotice('Expense added and balances updated.');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function toggleParticipant(memberId) {
    setParticipants((selected) => selected.includes(memberId)
      ? selected.filter((id) => id !== memberId)
      : [...selected, memberId]);
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="SplitEasy home">
          <span className="brand-mark">s</span>
          <span>spliteasy</span>
        </a>
        <span className="circle-label"><span className="online-dot" /> YOUR SHARED CIRCLE</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">LESS CHASING. MORE CHILLING.</p>
          <h1>Good times,<br /><span>even splits.</span></h1>
          <p className="hero-description">
            Roommates, dinners, weekend trips — keep shared expenses easy and everyone in the loop.
          </p>
          <div className="hero-note">
            <span className="sparkle">✳</span>
            <span>Every little expense, sorted.</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-coin coin-one">$</div>
          <div className="art-coin coin-two">↗</div>
          <div className="art-card">
            <div className="art-card-top"><span>THIS MONTH</span><span className="art-arrow">↗</span></div>
            <strong>{formatMoney(totalSpent)}</strong>
            <div className="art-rule"><i /></div>
            <div className="art-card-bottom"><span>shared together</span><span>✳</span></div>
          </div>
          <div className="art-doodle">~</div>
        </div>
      </section>

      {error && <div className="message error-message" role="alert">{error}</div>}
      {notice && <div className="message success-message" role="status">{notice}</div>}

      <section className="stats-grid" aria-label="Circle overview">
        <article className="stat-card">
          <span className="stat-icon mint-icon">↗</span>
          <span className="stat-label">TOTAL SHARED</span>
          <strong>{formatMoney(totalSpent)}</strong>
          <span className="stat-footnote">Across {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon peach-icon">◎</span>
          <span className="stat-label">IN YOUR CIRCLE</span>
          <strong>{members.length} <small>{members.length === 1 ? 'friend' : 'friends'}</small></strong>
          <span className="stat-footnote">The more, the merrier</span>
        </article>
        <article className="stat-card settle-stat">
          <span className="stat-icon lavender-icon">⇄</span>
          <span className="stat-label">TO SETTLE UP</span>
          <strong>{settlements.length} <small>{settlements.length === 1 ? 'payment' : 'payments'}</small></strong>
          <span className="stat-footnote">All squared away, soon</span>
        </article>
      </section>

      <section className="content-grid">
        <div className="main-column">
          <section className="panel balances-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">THE BIG PICTURE</p>
                <h2>Who owes what</h2>
              </div>
              <span className="heading-stamp">✳ FAIR & SQUARE</span>
            </div>
            {loading ? <p className="empty-copy">Getting your circle ready…</p>
              : !members.length ? (
                <p className="empty-copy">Add your friends to start keeping track together.</p>
              ) : (
                <>
                  <div className="balance-list">
                    {balances.map((balance, index) => (
                      <div className="balance-row" key={balance.memberId}>
                        <span className={`avatar avatar-${index % 5}`}>{balance.name[0].toUpperCase()}</span>
                        <span className="balance-name">{balance.name}</span>
                        <span className={`balance-amount ${balance.netCents > 0 ? 'positive' : balance.netCents < 0 ? 'negative' : ''}`}>
                          {balance.netCents > 0
                            ? `gets back ${formatMoney(balance.netCents)}`
                            : balance.netCents < 0
                              ? `owes ${formatMoney(-balance.netCents)}`
                              : 'all settled'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {settlements.length > 0 && (
                    <div className="settle-box">
                      <div className="settle-icon">↗</div>
                      <div className="settle-copy">
                        <span className="eyebrow">THE EASY WAY TO SQUARE UP</span>
                        {settlements.map((settlement) => (
                          <p key={`${settlement.fromId}-${settlement.toId}`}>
                            <strong>{settlement.fromName}</strong> pays <strong>{formatMoney(settlement.amountCents)}</strong> to <strong>{settlement.toName}</strong>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
          </section>

          <section className="panel activity-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">THE LATEST</p>
                <h2>Shared moments</h2>
              </div>
              <span className="activity-count">{expenses.length} TOTAL</span>
            </div>
            {expenses.length === 0 ? (
              <p className="empty-copy">Your first shared expense will show up here.</p>
            ) : (
              <div className="expense-list">
                {expenses.map((expense, index) => (
                  <article className="expense-row" key={expense.id}>
                    <span className={`expense-icon expense-icon-${index % 4}`}>{['↗', '✳', '◉', '⌂'][index % 4]}</span>
                    <div className="expense-info">
                      <strong>{expense.description}</strong>
                      <span>Paid by {expense.paidBy.name} · split with {expense.participants.map((person) => person.name).join(', ')}</span>
                    </div>
                    <div className="expense-cost">
                      <strong>{formatMoney(expense.amountCents)}</strong>
                      <span>{new Date(expense.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="side-column">
          <section className="panel form-panel">
            <p className="eyebrow">ADD TO THE POT</p>
            <h2>Log an expense</h2>
            <p className="panel-intro">One less thing to remember later.</p>
            <form onSubmit={addExpense}>
              <label className="field-label" htmlFor="description">WHAT WAS IT FOR?</label>
              <input
                id="description"
                maxLength="100"
                onChange={(event) => setDescription(event.target.value)}
                placeholder="e.g. Friday night pizza"
                required
                value={description}
              />
              <label className="field-label" htmlFor="amount">HOW MUCH?</label>
              <div className="amount-input"><span>$</span><input
                id="amount"
                min="0.01"
                max="1000000"
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                required
                step="0.01"
                type="number"
                value={amount}
              /></div>
              <label className="field-label" htmlFor="payer">WHO PAID?</label>
              <select id="payer" onChange={(event) => setPaidBy(event.target.value)} required value={paidBy}>
                <option value="" disabled>Choose a friend</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
              <fieldset className="participants-field">
                <legend className="field-label">SPLIT BETWEEN</legend>
                {members.length ? (
                  <div className="participant-list">
                    {members.map((member) => (
                      <label className="participant-option" key={member.id}>
                        <input
                          checked={participants.includes(member.id)}
                          onChange={() => toggleParticipant(member.id)}
                          type="checkbox"
                        />
                        <span>{member.name}</span>
                      </label>
                    ))}
                  </div>
                ) : <p className="form-hint">Add your friends below before logging an expense.</p>}
              </fieldset>
              <button className="primary-button" disabled={!members.length} type="submit">
                Add expense <span>↗</span>
              </button>
            </form>
          </section>

          <section className="panel people-panel">
            <div className="people-heading">
              <div><p className="eyebrow">GOOD COMPANY</p><h2>Your people</h2></div>
              <span className="people-count">{members.length}</span>
            </div>
            {members.length > 0 && (
              <div className="people-list">
                {members.map((member, index) => (
                  <div className="person" key={member.id}>
                    <span className={`avatar avatar-${index % 5}`}>{member.name[0].toUpperCase()}</span>
                    <span>{member.name}</span>
                  </div>
                ))}
              </div>
            )}
            <form className="add-person-form" onSubmit={addMember}>
              <input
                aria-label="Friend's name"
                maxLength="40"
                onChange={(event) => setMemberName(event.target.value)}
                placeholder="Add a friend"
                required
                value={memberName}
              />
              <button aria-label="Add friend" disabled={!memberName.trim()} type="submit">+</button>
            </form>
          </section>
          <p className="side-note"><span>✳</span> Good friendships are priceless.<br />Remembering who paid? Not so much.</p>
        </aside>
      </section>
      <footer className="footer"><span className="brand-mark">s</span> SPLITEASY <span>·</span> FRIENDSHIP, WITHOUT THE MATH</footer>
    </main>
  );
}
