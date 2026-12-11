import { useState } from 'react';

export default function SearchBar({ filters, onSearch }) {
  const [values, setValues] = useState(filters);
  const change = event => setValues({ ...values, [event.target.name]: event.target.value });
  return <form className="search-bar" onSubmit={event => { event.preventDefault(); onSearch(values); }}>
    <label>Title or company<input name="search" placeholder="Search opportunities" value={values.search} onChange={change} maxLength={150} /></label>
    <label>Employment type<select name="type" value={values.type} onChange={change}><option value="">All types</option>{['Internship', 'Full-time', 'Part-time'].map(type => <option key={type}>{type}</option>)}</select></label>
    <label>Location<input name="location" placeholder="Any location" value={values.location} onChange={change} maxLength={150} /></label>
    <button type="submit">Search</button><button type="button" className="secondary" onClick={() => { const empty = { search: '', type: '', location: '' }; setValues(empty); onSearch(empty); }}>Reset</button>
  </form>;
}
