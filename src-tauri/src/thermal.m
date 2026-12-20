#import <Foundation/Foundation.h>
#import <IOKit/pwr_mgt/IOPM.h>
#import <IOKit/pwr_mgt/IOPMLib.h>

// Solo lettura. Su alcuni modelli IOKit non pubblica tutti i limiti.
int lake_thermal(int *speed, int *scheduler) {
    @autoreleasepool {
        CFDictionaryRef limits = NULL;
        if (IOPMCopyCPUPowerStatus(&limits) == kIOReturnSuccess && limits) {
            NSDictionary *values = (__bridge NSDictionary *)limits;
            NSNumber *frequency = values[@kIOPMCPUPowerLimitProcessorSpeedKey];
            NSNumber *time = values[@kIOPMCPUPowerLimitSchedulerTimeKey];
            if (frequency) *speed = frequency.intValue;
            if (time) *scheduler = time.intValue;
            CFRelease(limits);
        }
        return (int)NSProcessInfo.processInfo.thermalState;
    }
}
