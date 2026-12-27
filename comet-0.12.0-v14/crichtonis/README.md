# Crichtonis — private 0.12.0 development build
Targets Foundry VTT 14.371 Stable. Static/documentation compatibility review and synthetic tests have been run; a licensed V14.371 world has not yet been exercised. Not an official release.

Install locally: back up your Foundry user data. Close Foundry. Extract the crichtonis/ folder to <User Data>/Data/systems/crichtonis/, with system.json at that directory's root. Launch 14.371 and select Crichtonis in a new disposable world. Each supplement is an independent module under Data/modules/<module-id>/module.json. Enable only desired supplements. Base compendiums are included; no optional purchase is required for base content. Do not overlay a running world or treat this development candidate as a verified migration. A prior system directory should be moved to a backup outside Data/systems before installing, rather than merging old and new LevelDB files.

No hosted manifest/download claims: the files are private and installation is via local ZIP extraction. Remote URLs must be generated only after an authorized deployment location is verified and live tests pass. The existing canonical manuscripts and source art are not changed by this build.

Read the root compatibility review, ID migration map and acceptance checklist included in the source distribution. Never alter existing world UUIDs on the basis of this private package ID map without a backup and explicit migration review.
