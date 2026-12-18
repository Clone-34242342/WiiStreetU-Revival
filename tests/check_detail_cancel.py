"""Run the plugin's cancellation callback with a simulated Wii U clock."""
from pathlib import Path
import subprocess
import tempfile

source = (Path(__file__).resolve().parents[1] / "plugin/streetview.c").read_text()
callback = source[source.index("static int checkJobCanceled("):source.index("static int runService(")]
test = r"""
#include <assert.h>
#include <stdatomic.h>
#include <string.h>
typedef long long OSTime, curl_off_t;
static atomic_bool stopping;
static OSTime now;
#define OSGetTime() now
#define OSMillisecondsToTicks(x) ((x)*100)
enum { DETAIL_LANE=4 };
struct Job {unsigned lane; char route[8]; OSTime canceledAt; _Bool dedicatedDetail; atomic_bool canceled;};
""" + callback + r"""
int main(void) {
    struct Job job = {.route="detail", .canceledAt=1000};
    #define stop() checkJobCanceled(&job, 0, 0, 0, 0)
    now=90000;
    assert(!stop());
    atomic_store(&job.canceled,1);
    assert(stop());
    now=1000+44999;
    assert(!stop());
    ++now;
    assert(stop());
    now=1000;
    strcpy(job.route,"tile");
    assert(stop());
    strcpy(job.route,"detail");
    assert(!stop());
    job.dedicatedDetail=1;
    assert(stop());
    assert(checkJobCanceled(&job,40000,30000,0,0));
    job.lane=DETAIL_LANE;
    assert(stop());
    assert(checkJobCanceled(&job,64000,1,0,0));
    assert(!checkJobCanceled(&job,40000,30000,0,0));
    now+=25000;
    assert(checkJobCanceled(&job,40000,30000,0,0));
    now=1000;
    atomic_store(&stopping,1);
    assert(checkJobCanceled(&job,40000,30000,0,0));
    assert(stop());
    atomic_store(&job.canceled,0);
    assert(stop());
}
"""
with tempfile.TemporaryDirectory() as d:
    exe = Path(d) / 'cancel'
    subprocess.run(['cc','-std=c11','-Wall','-Wextra','-Werror','-x','c','-','-o',exe],
                   input=test, text=True, check=True)
    subprocess.run([exe],check=True)
