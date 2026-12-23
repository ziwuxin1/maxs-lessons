const defaultProjectType='电子游戏';
const isProjectCourse=course=>/^(?:项目[一二三四]|单项目)$/.test(course);
const atMilestone=progress=>progress==='10%'||progress==='100%';
const needsProjectType=d=>isProjectCourse(d.course)&&atMilestone(d.progress);
function completeProjectType(d){
 if(d.status==='draft'&&needsProjectType(d)&&!String(d.type??'').trim())d.type=defaultProjectType;
 return d
}
