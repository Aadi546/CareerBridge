import { useSearchParams } from 'react-router-dom';
import SearchBar from '../../components/SearchBar';
import JobCard from '../../components/JobCard';
import Feedback from '../../components/Feedback';
import useApiData from '../../hooks/useApiData';

export default function BrowseJobs() {
  const [params, setParams] = useSearchParams();
  const filters = { search: params.get('search') || '', type: params.get('type') || '', location: params.get('location') || '' };
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  const { data, loading, error, refresh } = useApiData(`/jobs?${query}`);
  return <main><span className="eyebrow">TAKE THE NEXT STEP</span><h1>Find your next opportunity.</h1><p className="intro">Explore open jobs and internships that match your ambitions.</p>
    <SearchBar key={query} filters={filters} onSearch={values => setParams(Object.fromEntries(Object.entries(values).filter(([, value]) => value)))} />
    <Feedback loading={loading} error={error} retry={refresh} />
    {data && <><p className="results-count">{data.jobs.length} open {data.jobs.length === 1 ? 'opportunity' : 'opportunities'}</p><div className="job-grid">{data.jobs.map(job => <JobCard key={job._id} job={job} />)}</div>{!data.jobs.length && <div className="empty-state"><h2>No opportunities found</h2><p>Try a different search or check back for new listings.</p></div>}</>}
  </main>;
}
